"""Service managing secure resume upload extraction, conflict detection, and profile confirmation."""

from datetime import datetime, timezone
import re
from typing import Any, Dict, List, Optional
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.models.candidate import (
    Achievement,
    CandidateProfile,
    Certification,
    Education,
    Experience,
    ProfessionalDevelopment,
    Project,
    Skill,
)
from backend.app.models.resume_import import ResumeImport
from backend.app.schemas.resume_import import ResumeImportConfirmRequest
from backend.app.services.profile_service import ProfileService
from src.resume_builder.extraction.resume_parser import extract_structured_resume_from_bytes


def _slugify(val: str) -> str:
    s = re.sub(r"[^a-zA-Z0-9_-]+", "-", (val or "").strip().lower()).strip("-")
    return s[:80] or f"candidate-{uuid.uuid4().hex[:6]}"


class ResumeImportService:
    """Orchestrates PDF/DOCX resume imports without ever silently overwriting user data."""

    @staticmethod
    def create_import_from_upload(
        session: Session,
        user_id: uuid.UUID,
        filename: str,
        content: bytes,
        target_profile_identifier: Optional[str] = None,
    ) -> ResumeImport:
        target_profile: Optional[CandidateProfile] = None
        if target_profile_identifier:
            candidate = ProfileService.get_profile_by_id_or_slug(
                session, target_profile_identifier, user_id=user_id
            )
            if candidate and not candidate.is_synthetic and candidate.user_id == user_id:
                target_profile = candidate

        parsed = extract_structured_resume_from_bytes(filename=filename, content=content, use_ai=True)
        conflicts = (
            ResumeImportService.detect_conflicts(target_profile, parsed["extracted_data"])
            if target_profile
            else []
        )

        record = ResumeImport(
            id=uuid.uuid4(),
            user_id=user_id,
            target_profile_id=target_profile.id if target_profile else None,
            source_filename=filename[:255],
            file_type=parsed["file_type"],
            file_size_bytes=parsed["file_size_bytes"],
            content_sha256=parsed["content_sha256"],
            status="pending_review",
            extracted_data=parsed["extracted_data"],
            conflicts=conflicts,
            extraction_warnings=parsed["warnings"],
            injection_flags=parsed["injection_flags"],
        )
        session.add(record)
        session.commit()
        session.refresh(record)
        return record

    @staticmethod
    def detect_conflicts(profile: CandidateProfile, extracted: Dict[str, Any]) -> List[Dict[str, Any]]:
        """Identify conflicts or overlaps between extracted resume data and existing profile records."""
        conflicts: List[Dict[str, Any]] = []
        pi = extracted.get("personal_info") or {}

        field_pairs = [
            ("full_name", "Full Name", profile.full_name),
            ("email", "Email Address", profile.email),
            ("phone", "Phone Number", profile.phone),
            ("location", "Location", profile.location),
            ("professional_headline", "Headline", profile.professional_headline),
            ("professional_summary", "Professional Summary", profile.professional_summary),
        ]
        for key, label, existing_val in field_pairs:
            imp_obj = pi.get(key) or {}
            imp_val = str(imp_obj.get("value") or "").strip() if isinstance(imp_obj, dict) else str(imp_obj or "").strip()
            ex_str = str(existing_val or "").strip()
            if imp_val and ex_str and imp_val.lower() != ex_str.lower():
                conflicts.append({
                    "id": f"personal_info.{key}",
                    "section": "personal_info",
                    "field": key,
                    "label": label,
                    "existing_value": ex_str,
                    "imported_value": imp_val,
                    "recommended_action": "keep_existing",
                })

        existing_proj_titles = {p.title.strip().lower() for p in profile.projects}
        for idx, proj in enumerate(extracted.get("projects") or []):
            t = str(proj.get("title") or "").strip()
            if t and t.lower() in existing_proj_titles:
                conflicts.append({
                    "id": f"projects.{idx}",
                    "section": "projects",
                    "field": t,
                    "label": f"Duplicate Project: {t}",
                    "existing_value": t,
                    "imported_value": t,
                    "recommended_action": "keep_existing",
                })

        existing_exp_keys = {f"{e.role.strip().lower()}|{e.organization.strip().lower()}" for e in profile.experiences}
        for idx, exp in enumerate(extracted.get("experiences") or []):
            key = f"{str(exp.get('role') or '').strip().lower()}|{str(exp.get('organization') or '').strip().lower()}"
            if key != "|" and key in existing_exp_keys:
                conflicts.append({
                    "id": f"experiences.{idx}",
                    "section": "experiences",
                    "field": exp.get("role"),
                    "label": f"Overlapping Experience: {exp.get('role')} @ {exp.get('organization')}",
                    "existing_value": f"{exp.get('role')} @ {exp.get('organization')}",
                    "imported_value": f"{exp.get('role')} @ {exp.get('organization')}",
                    "recommended_action": "keep_existing",
                })

        return conflicts

    @staticmethod
    def confirm_import(
        session: Session,
        user_id: uuid.UUID,
        import_id: uuid.UUID,
        req: ResumeImportConfirmRequest,
    ) -> CandidateProfile:
        """Persist explicitly reviewed and confirmed extracted data into a new or existing profile."""
        record = session.execute(
            select(ResumeImport).filter_by(id=import_id, user_id=user_id)
        ).scalar_one_or_none()
        if not record:
            raise ValueError("Resume import session not found.")
        if record.status == "confirmed":
            raise ValueError("This resume import has already been confirmed.")

        reviewed = req.reviewed_data or {}
        pi = reviewed.get("personal_info") or {}
        selected = set(req.selected_sections or [])

        def _val(field_key: str) -> str:
            raw = pi.get(field_key)
            if isinstance(raw, dict):
                return str(raw.get("value") or "").strip()
            return str(raw or "").strip()

        profile: Optional[CandidateProfile] = None

        if req.mode == "create_new":
            full_name = req.new_profile_name or _val("full_name") or "Imported Candidate"
            base_slug = _slugify(full_name)
            candidate_slug = base_slug
            idx = 2
            while session.execute(select(CandidateProfile).filter_by(slug=candidate_slug)).scalar_one_or_none():
                candidate_slug = f"{base_slug}-{idx}"
                idx += 1

            profile = CandidateProfile(
                id=uuid.uuid4(),
                user_id=user_id,
                slug=candidate_slug,
                full_name=full_name[:255],
                display_name=full_name.upper()[:255],
                email=_val("email") or None,
                phone=_val("phone") or None,
                location=_val("location") or None,
                professional_headline=_val("professional_headline") or None,
                professional_summary=_val("professional_summary") or None,
                links=pi.get("links") if isinstance(pi.get("links"), dict) else {},
                config_rules={"source": "resume_import"},
                is_synthetic=False,
            )
            session.add(profile)
            session.flush()
        else:
            target_id = req.target_profile_id or (str(record.target_profile_id) if record.target_profile_id else None)
            if not target_id:
                raise ValueError("target_profile_id is required for merge/replace import mode.")
            profile = ProfileService.get_profile_by_id_or_slug(session, target_id, user_id=user_id)
            if not profile or profile.is_synthetic or profile.user_id != user_id:
                raise ValueError("Target candidate profile is not writable or does not exist.")

            if "personal_info" in selected:
                resolutions = req.conflict_resolutions or {}
                for f_key in ("full_name", "email", "phone", "location", "professional_headline", "professional_summary"):
                    imp_v = _val(f_key)
                    if not imp_v:
                        continue
                    cur_v = getattr(profile, f_key, None)
                    c_id = f"personal_info.{f_key}"
                    choice = resolutions.get(c_id)
                    if not cur_v or req.mode == "replace" or choice == "use_imported":
                        setattr(profile, f_key, imp_v)
                        if f_key == "full_name":
                            profile.display_name = imp_v.upper()[:255]
                if isinstance(pi.get("links"), dict):
                    merged_links = dict(profile.links or {})
                    for lk, lv in pi["links"].items():
                        if isinstance(lv, dict) and lv.get("url") and (req.mode == "replace" or lk not in merged_links):
                            merged_links[lk] = lv
                    profile.links = merged_links

        # Child sections persistence (merge deduplicates; replace clears target section first)
        if "skills" in selected:
            if req.mode == "replace":
                for old in list(profile.skills):
                    session.delete(old)
                session.flush()
            existing_skills = {s.skill_name.strip().lower() for s in profile.skills}
            order = len(profile.skills)
            for s in reviewed.get("skills") or []:
                s_name = str(s.get("skill_name") or "").strip() if isinstance(s, dict) else str(s).strip()
                s_cat = str(s.get("category") or "Imported Skills").strip() if isinstance(s, dict) else "Imported Skills"
                if s_name and s_name.lower() not in existing_skills:
                    existing_skills.add(s_name.lower())
                    session.add(Skill(id=uuid.uuid4(), profile_id=profile.id, category=s_cat[:100], skill_name=s_name[:100], display_order=order))
                    order += 1

        if "educations" in selected:
            if req.mode == "replace":
                for old in list(profile.educations):
                    session.delete(old)
                session.flush()
            existing_edu = {e.degree.strip().lower() for e in profile.educations}
            order = len(profile.educations)
            for ed in reviewed.get("educations") or []:
                deg = str(ed.get("degree") or "").strip()
                inst = str(ed.get("institution") or "").strip() or "Institution"
                if deg and deg.lower() not in existing_edu:
                    existing_edu.add(deg.lower())
                    session.add(Education(
                        id=uuid.uuid4(),
                        profile_id=profile.id,
                        degree=deg[:255],
                        institution=inst[:255],
                        duration=ed.get("duration"),
                        cgpa=ed.get("cgpa"),
                        source="resume_import",
                        display_order=order,
                    ))
                    order += 1

        if "experiences" in selected:
            if req.mode == "replace":
                for old in list(profile.experiences):
                    session.delete(old)
                session.flush()
            existing_exp = {f"{e.role.strip().lower()}|{e.organization.strip().lower()}" for e in profile.experiences}
            order = len(profile.experiences)
            for idx, ex in enumerate(reviewed.get("experiences") or []):
                role = str(ex.get("role") or "").strip()
                org = str(ex.get("organization") or "").strip() or "Organization"
                exp_key = f"{role.lower()}|{org.lower()}"
                res_choice = (req.conflict_resolutions or {}).get(f"experiences.{idx}")
                if role and (exp_key not in existing_exp or res_choice == "keep_both" or req.mode == "replace"):
                    existing_exp.add(exp_key)
                    session.add(Experience(
                        id=uuid.uuid4(),
                        profile_id=profile.id,
                        role=role[:255],
                        organization=org[:255],
                        duration=ex.get("duration"),
                        bullets=[str(b).strip() for b in (ex.get("bullets") or []) if str(b).strip()],
                        source="resume_import",
                        display_order=order,
                    ))
                    order += 1

        if "projects" in selected:
            if req.mode == "replace":
                for old in list(profile.projects):
                    session.delete(old)
                session.flush()
            existing_proj_slugs = {p.slug for p in profile.projects}
            existing_proj_titles = {p.title.strip().lower() for p in profile.projects}
            order = len(profile.projects)
            for idx, pr in enumerate(reviewed.get("projects") or []):
                title = str(pr.get("title") or "").strip()
                if not title:
                    continue
                res_choice = (req.conflict_resolutions or {}).get(f"projects.{idx}")
                if title.lower() in existing_proj_titles and req.mode != "replace" and res_choice != "keep_both":
                    continue
                base_slug = _slugify(title)
                slug = base_slug
                n = 2
                while slug in existing_proj_slugs:
                    slug = f"{base_slug}-{n}"
                    n += 1
                existing_proj_slugs.add(slug)
                existing_proj_titles.add(title.lower())
                session.add(Project(
                    id=uuid.uuid4(),
                    profile_id=profile.id,
                    slug=slug,
                    title=title[:255],
                    subtitle=str(pr.get("subtitle") or "")[:255] or None,
                    skills=[str(s).strip() for s in (pr.get("skills") or []) if str(s).strip()],
                    bullets=[str(b).strip() for b in (pr.get("bullets") or []) if str(b).strip()],
                    links=[l for l in (pr.get("links") or []) if isinstance(l, dict) and l.get("url")],
                    source_type="resume_import",
                    verification_status="verified",
                    display_order=order,
                ))
                order += 1

        if "certifications" in selected:
            if req.mode == "replace":
                for old in list(profile.certifications):
                    session.delete(old)
                session.flush()
            existing_certs = {c.name.strip().lower() for c in profile.certifications}
            order = len(profile.certifications)
            for ct in reviewed.get("certifications") or []:
                c_name = str(ct.get("name") or "").strip() if isinstance(ct, dict) else str(ct).strip()
                if c_name and c_name.lower() not in existing_certs:
                    existing_certs.add(c_name.lower())
                    session.add(Certification(
                        id=uuid.uuid4(),
                        profile_id=profile.id,
                        name=c_name[:255],
                        issuer=ct.get("issuer") if isinstance(ct, dict) else None,
                        issue_date=ct.get("issue_date") if isinstance(ct, dict) else None,
                        display_order=order,
                    ))
                    order += 1

        if "achievements" in selected:
            if req.mode == "replace":
                for old in list(profile.achievements):
                    session.delete(old)
                session.flush()
            existing_ach = {a.title.strip().lower() for a in profile.achievements}
            order = len(profile.achievements)
            for ac in reviewed.get("achievements") or []:
                a_title = str(ac.get("title") or "").strip() if isinstance(ac, dict) else str(ac).strip()
                if a_title and a_title.lower() not in existing_ach:
                    existing_ach.add(a_title.lower())
                    session.add(Achievement(
                        id=uuid.uuid4(),
                        profile_id=profile.id,
                        title=a_title[:255],
                        description=ac.get("description") if isinstance(ac, dict) else a_title,
                        source="resume_import",
                        display_order=order,
                    ))
                    order += 1

        if "professional_developments" in selected:
            if req.mode == "replace":
                for old in list(profile.professional_developments):
                    session.delete(old)
                session.flush()
            existing_pd = {p.title.strip().lower() for p in profile.professional_developments}
            order = len(profile.professional_developments)
            for pd in reviewed.get("professional_developments") or []:
                p_title = str(pd.get("title") or "").strip() if isinstance(pd, dict) else str(pd).strip()
                if p_title and p_title.lower() not in existing_pd:
                    existing_pd.add(p_title.lower())
                    session.add(ProfessionalDevelopment(
                        id=uuid.uuid4(),
                        profile_id=profile.id,
                        title=p_title[:255],
                        organization=str(pd.get("organization") or "Verified Training")[:255] if isinstance(pd, dict) else "Verified Training",
                        date=pd.get("date") if isinstance(pd, dict) else None,
                        bullets=pd.get("bullets") or [] if isinstance(pd, dict) else [],
                        source="resume_import",
                        display_order=order,
                    ))
                    order += 1

        record.status = "confirmed"
        record.target_profile_id = profile.id
        record.confirmed_at = datetime.now(timezone.utc)
        session.commit()

        return ProfileService.get_profile_by_id_or_slug(session, str(profile.id), user_id=user_id)
