"""API v1 endpoints for AI Cover Letter generation, editing, paragraph refinement, and PDF export."""

from typing import Optional
import uuid
from fastapi import APIRouter, Depends, Query, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from backend.app.config import settings
from backend.app.core.auth import AuthenticatedUser, get_current_user
from backend.app.core.rate_limiter import user_rate_limit
from backend.app.database.session import get_db
from backend.app.schemas.cover_letter import (
    CoverLetterGenerateRequest,
    CoverLetterPaginationResponse,
    CoverLetterParagraphAssistRequest,
    CoverLetterParagraphAssistResponse,
    CoverLetterRegenerateRequest,
    CoverLetterResponse,
    CoverLetterUpdateRequest,
)
from backend.app.services.cover_letter_service import CoverLetterService

router = APIRouter(prefix="/cover-letters", tags=["Cover Letters"])


@router.get(
    "",
    response_model=CoverLetterPaginationResponse,
    summary="List saved cover letters",
)
def list_cover_letters(
    page: int = Query(1, ge=1),
    size: int = Query(20, ge=1, le=100),
    resume_id: Optional[uuid.UUID] = Query(None),
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return CoverLetterService.list_cover_letters(
        db=db,
        current_user=current_user,
        page=page,
        size=size,
        resume_id=resume_id,
    )


@router.post(
    "/generate",
    response_model=CoverLetterResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Generate tailored AI cover letter",
    dependencies=[Depends(user_rate_limit(max_requests=settings.rate_limit_generation_per_minute, window_seconds=60))],
)
def generate_cover_letter(
    request: CoverLetterGenerateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return CoverLetterService.generate(db=db, current_user=current_user, request=request)


@router.get(
    "/{cover_letter_id}",
    response_model=CoverLetterResponse,
    summary="Retrieve a specific cover letter",
)
def get_cover_letter(
    cover_letter_id: uuid.UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cl = CoverLetterService._resolve_owned_cover_letter(db, cover_letter_id, current_user)
    return CoverLetterService.serialize(cl)


@router.patch(
    "/{cover_letter_id}",
    response_model=CoverLetterResponse,
    summary="Save manual edits to a cover letter",
)
def update_cover_letter(
    cover_letter_id: uuid.UUID,
    request: CoverLetterUpdateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return CoverLetterService.update(
        db=db,
        current_user=current_user,
        cover_letter_id=cover_letter_id,
        request=request,
    )


@router.post(
    "/{cover_letter_id}/regenerate",
    response_model=CoverLetterResponse,
    summary="Regenerate full cover letter draft",
    dependencies=[Depends(user_rate_limit(max_requests=settings.rate_limit_generation_per_minute, window_seconds=60))],
)
def regenerate_cover_letter(
    cover_letter_id: uuid.UUID,
    request: CoverLetterRegenerateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return CoverLetterService.regenerate(
        db=db,
        current_user=current_user,
        cover_letter_id=cover_letter_id,
        request=request,
    )


@router.post(
    "/{cover_letter_id}/improve-paragraph",
    response_model=CoverLetterParagraphAssistResponse,
    summary="Improve a single paragraph cleanly",
    dependencies=[Depends(user_rate_limit(max_requests=settings.rate_limit_analysis_per_minute, window_seconds=60))],
)
def improve_cover_letter_paragraph(
    cover_letter_id: uuid.UUID,
    request: CoverLetterParagraphAssistRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return CoverLetterService.improve_paragraph(
        db=db,
        current_user=current_user,
        cover_letter_id=cover_letter_id,
        request=request,
    )


@router.delete(
    "/{cover_letter_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a saved cover letter",
)
def delete_cover_letter(
    cover_letter_id: uuid.UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    CoverLetterService.delete(db=db, current_user=current_user, cover_letter_id=cover_letter_id)


@router.get(
    "/{cover_letter_id}/export/pdf",
    summary="Export cover letter to A4 PDF",
    dependencies=[Depends(user_rate_limit(max_requests=settings.rate_limit_export_per_minute, window_seconds=60))],
)
def export_cover_letter_pdf(
    cover_letter_id: uuid.UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    output_path, safe_filename = CoverLetterService.export_pdf(
        db=db,
        current_user=current_user,
        cover_letter_id=cover_letter_id,
    )
    return FileResponse(
        path=str(output_path),
        filename=safe_filename,
        media_type="application/pdf",
    )
