"""SQLAlchemy model for persisted, multi-tenant AI Cover Letters."""

import uuid
from typing import TYPE_CHECKING, Any, Dict, Optional
from sqlalchemy import ForeignKey, Integer, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.database.base import Base, JSONVariant, TimestampMixin

if TYPE_CHECKING:
    from backend.app.models.resume import Resume


class CoverLetter(Base, TimestampMixin):
    """Generated and user-edited cover letter linked to an owned Resume and Job Description."""

    __tablename__ = "cover_letters"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        ForeignKey("auth.users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    resume_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        ForeignKey("resumes.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    profile_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid,
        ForeignKey("candidate_profiles.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    job_title: Mapped[str] = mapped_column(String(255), nullable=False)
    company_name: Mapped[str] = mapped_column(String(255), nullable=False)
    recipient_name: Mapped[str] = mapped_column(String(255), default="Hiring Manager", nullable=False)
    raw_jd_text: Mapped[str] = mapped_column(Text, nullable=False)

    generated_content: Mapped[str] = mapped_column(Text, nullable=False)
    edited_content: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    structured_sections: Mapped[Dict[str, Any]] = mapped_column(JSONVariant, default=dict, nullable=False)
    matched_highlights: Mapped[Dict[str, Any]] = mapped_column(JSONVariant, default=dict, nullable=False)

    model_used: Mapped[str] = mapped_column(String(100), default="offline", nullable=False)
    generation_count: Mapped[int] = mapped_column(Integer, default=1, nullable=False)

    resume: Mapped["Resume"] = relationship("Resume")
