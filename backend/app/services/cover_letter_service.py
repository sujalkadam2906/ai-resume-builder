"""Business logic for multi-tenant AI Cover Letter generation, editing, and PDF export."""

from __future__ import annotations

import math
from pathlib import Path
import re
from typing import Any, Dict, List, Optional, Tuple
import uuid
from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from backend.app.config import settings
from backend.app.core.auth import AuthenticatedUser
from backend.app.models.candidate import CandidateProfile
from backend.app.models.cover_letter import CoverLetter
from backend.app.models.resume import Resume
from backend.app.schemas.cover_letter import (
    CoverLetterGenerateRequest,
    CoverLetterPaginationResponse,
    CoverLetterParagraphAssistRequest,
    CoverLetterParagraphAssistResponse,
    CoverLetterRegenerateRequest,
    CoverLetterResponse,
    CoverLetterSectionsSchema,
    CoverLetterUpdateRequest,
)
from src.resume_builder.cover_letter import (
    format_cover_letter_text,
    generate_cover_letter_draft,
    refine_cover_letter_paragraph,
    sync_sections_with_text,
)
from src.resume_builder.renderers.cover_letter_pdf_renderer import (
    build_safe_cover_letter_filename,
    render_cover_letter_pdf,
)


DEV_FALLBACK_UUID = uuid.uuid5(uuid.NAMESPACE_DNS, "dev-local-user")


class CoverLetterService:
    """Service layer managing cover letter lifecycle under strict tenant ownership."""

    @staticmethod
    def _resolve_owned_resume(
        db: Session,
        resume_id: uuid.UUID,
        current_user: AuthenticatedUser,
    ) -> Resume:
        resume = db.execute(select(Resume).filter_by(id=resume_id)).scalar_one_or_none()
        is_owner = resume and (
            resume.user_id == current_user.user_uuid
            or (
                not settings.is_production
                and resume.user_id is None
                and current_user.user_uuid == DEV_FALLBACK_UUID
            )
        )
        if not is_owner:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Resume '{resume_id}' not found.",
            )
        return resume

    @staticmethod
    def _resolve_candidate_for_resume(
        db: Session,
        resume: Resume,
        current_user: AuthenticatedUser,
    ) -> Optional[CandidateProfile]:
        if not resume.profile_id:
            return None
        candidate = (
            db.execute(
                select(CandidateProfile)
                .options(
                    selectinload(CandidateProfile.educations),
                    selectinload(CandidateProfile.experiences),
                    selectinload(CandidateProfile.skills),
                    selectinload(CandidateProfile.projects),
                    selectinload(CandidateProfile.certifications),
                    selectinload(CandidateProfile.achievements),
                )
                .filter(CandidateProfile.id == resume.profile_id)
            )
            .scalar_one_or_none()
        )
        if not candidate:
            return None
        # Strict isolation: never leak another user's profile even by indirect ID
        if candidate.user_id not in (current_user.user_uuid, resume.user_id, None):
            return None
        return candidate

    @staticmethod
    def _resolve_owned_cover_letter(
        db: Session,
        cover_letter_id: uuid.UUID,
        current_user: AuthenticatedUser,
    ) -> CoverLetter:
        cl = (
            db.execute(
                select(CoverLetter)
                .options(selectinload(CoverLetter.resume))
                .filter(
                    CoverLetter.id == cover_letter_id,
                    CoverLetter.user_id == current_user.user_uuid,
                )
            )
            .scalar_one_or_none()
        )
        if not cl:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Cover letter '{cover_letter_id}' not found.",
            )
        return cl

    @staticmethod
    def serialize(cl: CoverLetter, warnings: Optional[List[str]] = None) -> CoverLetterResponse:
        effective = cl.edited_content if cl.edited_content and cl.edited_content.strip() else cl.generated_content
        has_edits = bool(
            cl.edited_content is not None
            and cl.edited_content.strip()
            and cl.edited_content.strip() != (cl.generated_content or "").strip()
        )
        sections = CoverLetterSectionsSchema.model_validate(cl.structured_sections or {})
        highlights = cl.matched_highlights or {}
        return CoverLetterResponse(
            id=cl.id,
            user_id=cl.user_id,
            resume_id=cl.resume_id,
            profile_id=cl.profile_id,
            resume_title=cl.resume.resume_title if cl.resume else None,
            job_title=cl.job_title,
            company_name=cl.company_name,
            recipient_name=cl.recipient_name,
            raw_jd_text=cl.raw_jd_text,
            generated_content=cl.generated_content,
            edited_content=cl.edited_content,
            effective_content=effective,
            structured_sections=sections,
            matched_highlights=highlights,
            model_used=cl.model_used,
            generation_count=cl.generation_count,
            has_user_edits=has_edits,
            warnings=warnings or [],
            created_at=cl.created_at,
            updated_at=cl.updated_at,
        )

    @staticmethod
    def list_cover_letters(
        db: Session,
        current_user: AuthenticatedUser,
        page: int = 1,
        size: int = 20,
        resume_id: Optional[uuid.UUID] = None,
    ) -> CoverLetterPaginationResponse:
        base_filter = [CoverLetter.user_id == current_user.user_uuid]
        if resume_id:
            base_filter.append(CoverLetter.resume_id == resume_id)

        total = db.execute(select(func.count(CoverLetter.id)).filter(*base_filter)).scalar() or 0
        rows = (
            db.execute(
                select(CoverLetter)
                .options(selectinload(CoverLetter.resume))
                .filter(*base_filter)
                .order_by(CoverLetter.updated_at.desc())
                .offset((page - 1) * size)
                .limit(size)
            )
            .scalars()
            .all()
        )
        pages = max(1, math.ceil(total / size)) if total else 1
        return CoverLetterPaginationResponse(
            items=[CoverLetterService.serialize(r) for r in rows],
            total=total,
            page=page,
            size=size,
            pages=pages,
        )

    @staticmethod
    def generate(
        db: Session,
        current_user: AuthenticatedUser,
        request: CoverLetterGenerateRequest,
    ) -> CoverLetterResponse:
        resume = CoverLetterService._resolve_owned_resume(db, request.resume_id, current_user)
        candidate = CoverLetterService._resolve_candidate_for_resume(db, resume, current_user)

        draft = generate_cover_letter_draft(
            manifest_dict=resume.editable_manifest or {},
            raw_jd_text=request.raw_jd_text,
            candidate=candidate,
            company_name=request.company_name,
            job_title=request.job_title,
            recipient_name=request.recipient_name,
            requested_provider=request.ai_provider,
        )

        cl = CoverLetter(
            user_id=current_user.user_uuid,
            resume_id=resume.id,
            profile_id=resume.profile_id,
            job_title=draft["job_title"],
            company_name=draft["company_name"],
            recipient_name=draft["recipient_name"],
            raw_jd_text=request.raw_jd_text,
            generated_content=draft["generated_content"],
            edited_content=None,
            structured_sections=draft["structured_sections"],
            matched_highlights=draft["matched_highlights"],
            model_used=draft["model_used"],
            generation_count=1,
        )
        db.add(cl)
        db.commit()
        db.refresh(cl)
        cl.resume = resume
        return CoverLetterService.serialize(cl, warnings=draft.get("warnings"))

    @staticmethod
    def regenerate(
        db: Session,
        current_user: AuthenticatedUser,
        cover_letter_id: uuid.UUID,
        request: CoverLetterRegenerateRequest,
    ) -> CoverLetterResponse:
        cl = CoverLetterService._resolve_owned_cover_letter(db, cover_letter_id, current_user)
        has_edits = bool(
            cl.edited_content is not None
            and cl.edited_content.strip()
            and cl.edited_content.strip() != (cl.generated_content or "").strip()
        )
        if has_edits and not request.confirm_overwrite_edits:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This cover letter contains custom edits. Confirm overwrite before regenerating the full draft.",
            )

        resume = CoverLetterService._resolve_owned_resume(db, cl.resume_id, current_user)
        candidate = CoverLetterService._resolve_candidate_for_resume(db, resume, current_user)

        jd_text = request.raw_jd_text or cl.raw_jd_text
        draft = generate_cover_letter_draft(
            manifest_dict=resume.editable_manifest or {},
            raw_jd_text=jd_text,
            candidate=candidate,
            company_name=request.company_name if request.company_name is not None else cl.company_name,
            job_title=request.job_title if request.job_title is not None else cl.job_title,
            recipient_name=request.recipient_name if request.recipient_name is not None else cl.recipient_name,
            requested_provider=request.ai_provider,
        )

        cl.raw_jd_text = jd_text
        cl.job_title = draft["job_title"]
        cl.company_name = draft["company_name"]
        cl.recipient_name = draft["recipient_name"]
        cl.generated_content = draft["generated_content"]
        cl.edited_content = None
        cl.structured_sections = draft["structured_sections"]
        cl.matched_highlights = draft["matched_highlights"]
        cl.model_used = draft["model_used"]
        cl.generation_count = (cl.generation_count or 1) + 1

        db.commit()
        db.refresh(cl)
        cl.resume = resume
        return CoverLetterService.serialize(cl, warnings=draft.get("warnings"))

    @staticmethod
    def improve_paragraph(
        db: Session,
        current_user: AuthenticatedUser,
        cover_letter_id: uuid.UUID,
        request: CoverLetterParagraphAssistRequest,
    ) -> CoverLetterParagraphAssistResponse:
        cl = CoverLetterService._resolve_owned_cover_letter(db, cover_letter_id, current_user)
        resume = CoverLetterService._resolve_owned_resume(db, cl.resume_id, current_user)
        candidate = CoverLetterService._resolve_candidate_for_resume(db, resume, current_user)

        result = refine_cover_letter_paragraph(
            manifest_dict=resume.editable_manifest or {},
            raw_jd_text=cl.raw_jd_text,
            section_key=request.section_key,
            current_text=request.current_text,
            instruction=request.instruction,
            candidate=candidate,
            requested_provider=request.ai_provider,
        )
        return CoverLetterParagraphAssistResponse(**result)

    @staticmethod
    def update(
        db: Session,
        current_user: AuthenticatedUser,
        cover_letter_id: uuid.UUID,
        request: CoverLetterUpdateRequest,
    ) -> CoverLetterResponse:
        cl = CoverLetterService._resolve_owned_cover_letter(db, cover_letter_id, current_user)
        sections: Dict[str, Any] = dict(cl.structured_sections or {})

        if request.job_title is not None:
            cl.job_title = request.job_title.strip()
        if request.company_name is not None:
            cl.company_name = request.company_name.strip()
            sections["company_name"] = cl.company_name
        if request.recipient_name is not None:
            cl.recipient_name = request.recipient_name.strip()
            sections["recipient_name"] = cl.recipient_name
            sections["salutation"] = f"Dear {cl.recipient_name},"

        if request.job_title is not None or request.company_name is not None:
            comp = cl.company_name
            sections["subject"] = (
                f"Application for {cl.job_title} — {comp}"
                if comp and comp != "Hiring Team"
                else f"Application for {cl.job_title}"
            )

        if request.structured_sections is not None:
            sections = request.structured_sections.model_dump()
            cl.job_title = cl.job_title or sections.get("subject", "").replace("Application for ", "")
            cl.company_name = sections.get("company_name") or cl.company_name
            cl.recipient_name = sections.get("recipient_name") or cl.recipient_name
            cl.structured_sections = sections
            cl.edited_content = (
                request.edited_content.strip()
                if request.edited_content
                else format_cover_letter_text(sections)
            )
        elif request.edited_content is not None:
            cleaned_edit = request.edited_content.strip()
            cl.edited_content = cleaned_edit
            cl.structured_sections = sync_sections_with_text(sections, cleaned_edit)
        else:
            cl.structured_sections = sections

        db.commit()
        db.refresh(cl)
        return CoverLetterService.serialize(cl)

    @staticmethod
    def delete(
        db: Session,
        current_user: AuthenticatedUser,
        cover_letter_id: uuid.UUID,
    ) -> None:
        cl = CoverLetterService._resolve_owned_cover_letter(db, cover_letter_id, current_user)
        db.delete(cl)
        db.commit()

    @staticmethod
    def export_pdf(
        db: Session,
        current_user: AuthenticatedUser,
        cover_letter_id: uuid.UUID,
    ) -> Tuple[Path, str]:
        cl = CoverLetterService._resolve_owned_cover_letter(db, cover_letter_id, current_user)
        sections = dict(cl.structured_sections or {})
        if cl.edited_content and cl.edited_content.strip():
            # Ensure PDF always matches saved user edits
            sections = sync_sections_with_text(sections, cl.edited_content)

        safe_user_dir = re.sub(r"[^a-zA-Z0-9_\-]", "", str(current_user.user_uuid)) or "default"
        storage_root = settings.storage_path.resolve()
        export_dir = (storage_root / "cover_letters" / safe_user_dir).resolve()
        if not str(export_dir).startswith(str(storage_root)):
            raise ValueError("Invalid export path resolution.")
        export_dir.mkdir(parents=True, exist_ok=True)

        safe_filename = build_safe_cover_letter_filename(cl.company_name, cl.job_title)
        output_path = export_dir / f"{cl.id}_{safe_filename}"

        render_cover_letter_pdf(sections, output_path)
        if not output_path.exists() or output_path.stat().st_size == 0:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Cover letter PDF generation produced an empty file.",
            )
        return output_path, safe_filename
