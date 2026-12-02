"""Resume Import API endpoints supporting PDF/DOCX extraction, review, and conflict resolution."""

from typing import List, Optional
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from backend.app.config import settings
from backend.app.core.auth import AuthenticatedUser, get_current_user
from backend.app.core.rate_limiter import user_rate_limit
from backend.app.database.session import get_db
from backend.app.models.resume_import import ResumeImport
from backend.app.schemas.profile import CandidateProfileDetail
from backend.app.schemas.resume_import import (
    ResumeImportConfirmRequest,
    ResumeImportResponse,
)
from backend.app.services.resume_import_service import ResumeImportService
from src.resume_builder.extraction.resume_parser import (
    MAX_RESUME_UPLOAD_BYTES,
    InvalidResumeFileError,
)

router = APIRouter(prefix="/imports", tags=["Resume Import"])


@router.post(
    "/resume",
    response_model=ResumeImportResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Upload and extract an existing resume (PDF/DOCX)",
    dependencies=[Depends(user_rate_limit(max_requests=settings.rate_limit_import_per_minute, window_seconds=60))],
)
async def upload_and_extract_resume(
    file: UploadFile = File(...),
    target_profile_id: Optional[str] = Form(None),
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    content = await file.read(MAX_RESUME_UPLOAD_BYTES + 1)
    if len(content) > MAX_RESUME_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"Uploaded file exceeds maximum allowed size of {MAX_RESUME_UPLOAD_BYTES // (1024 * 1024)} MB.",
        )
    try:
        return ResumeImportService.create_import_from_upload(
            session=db,
            user_id=current_user.user_uuid,
            filename=file.filename or "resume.pdf",
            content=content,
            target_profile_identifier=target_profile_id,
        )
    except InvalidResumeFileError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))


@router.get(
    "",
    response_model=List[ResumeImportResponse],
    summary="List recent resume import sessions",
)
def list_resume_imports(
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = (
        select(ResumeImport)
        .filter_by(user_id=current_user.user_uuid)
        .order_by(desc(ResumeImport.created_at))
        .limit(20)
    )
    return db.execute(stmt).scalars().all()


@router.get(
    "/{import_id}",
    response_model=ResumeImportResponse,
    summary="Get resume import review session",
)
def get_resume_import(
    import_id: uuid.UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = db.execute(
        select(ResumeImport).filter_by(id=import_id, user_id=current_user.user_uuid)
    ).scalar_one_or_none()
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Import session not found.")
    return record


@router.post(
    "/{import_id}/confirm",
    response_model=CandidateProfileDetail,
    summary="Confirm reviewed resume extraction into candidate profile",
)
def confirm_resume_import(
    import_id: uuid.UUID,
    payload: ResumeImportConfirmRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return ResumeImportService.confirm_import(
            session=db,
            user_id=current_user.user_uuid,
            import_id=import_id,
            req=payload,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))


@router.delete(
    "/{import_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Discard a pending resume import session",
)
def discard_resume_import(
    import_id: uuid.UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = db.execute(
        select(ResumeImport).filter_by(id=import_id, user_id=current_user.user_uuid)
    ).scalar_one_or_none()
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Import session not found.")
    db.delete(record)
    db.commit()
    return None
