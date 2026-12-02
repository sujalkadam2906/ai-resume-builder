"""SQLAlchemy model for Existing Resume Imports (PDF/DOCX extraction and user review state)."""

import uuid
from datetime import datetime
from typing import Any, Dict, List, Optional
from sqlalchemy import DateTime, ForeignKey, Integer, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from backend.app.database.base import Base, JSONVariant, TimestampMixin


class ResumeImport(Base, TimestampMixin):
    """Stores parsed, unconfirmed resume extraction state for user review and conflict resolution.
    Original uploaded binary files are deleted immediately after extraction; only structured JSON is retained temporarily.
    """

    __tablename__ = "resume_imports"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        ForeignKey("auth.users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    target_profile_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid,
        ForeignKey("candidate_profiles.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    source_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    file_type: Mapped[str] = mapped_column(String(20), nullable=False)  # pdf | docx
    file_size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    content_sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(
        String(50), default="pending_review", nullable=False
    )  # pending_review | confirmed | discarded | failed

    extracted_data: Mapped[Dict[str, Any]] = mapped_column(JSONVariant, default=dict, nullable=False)
    conflicts: Mapped[List[Dict[str, Any]]] = mapped_column(JSONVariant, default=list, nullable=False)
    extraction_warnings: Mapped[List[str]] = mapped_column(JSONVariant, default=list, nullable=False)
    injection_flags: Mapped[List[str]] = mapped_column(JSONVariant, default=list, nullable=False)
    confirmed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
