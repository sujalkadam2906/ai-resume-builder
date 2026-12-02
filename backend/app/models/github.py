"""SQLAlchemy models for GitHub account connections and discovered repositories."""

import uuid
from datetime import datetime
from typing import TYPE_CHECKING, Any, Dict, List, Optional
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.database.base import Base, JSONVariant, TimestampMixin

if TYPE_CHECKING:
    from backend.app.models.candidate import Project


class GitHubConnection(Base, TimestampMixin):
    """Per-user GitHub OAuth / integration connection with encrypted token storage."""

    __tablename__ = "github_connections"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        ForeignKey("auth.users.id", ondelete="CASCADE"),
        unique=True,
        index=True,
        nullable=False,
    )
    github_user_id: Mapped[str] = mapped_column(String(64), nullable=False)
    github_username: Mapped[str] = mapped_column(String(100), index=True, nullable=False)
    avatar_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    # Encrypted OAuth token — NEVER serialized to API responses or logs
    encrypted_access_token: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    token_scope: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    allow_private_repos: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    allow_ai_private_analysis: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    connection_status: Mapped[str] = mapped_column(
        String(50), default="connected", nullable=False
    )  # connected | expired | revoked | disconnected
    last_sync_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    last_sync_status: Mapped[Optional[str]] = mapped_column(
        String(50), nullable=True
    )  # idle | syncing | completed | partial | failed | rate_limited
    last_sync_error: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    sync_cursor_etag: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)

    repositories: Mapped[List["GitHubRepository"]] = relationship(
        back_populates="connection",
        cascade="all, delete-orphan",
    )


class GitHubRepository(Base, TimestampMixin):
    """Discovered GitHub repository snapshot separate from user-approved resume projects."""

    __tablename__ = "github_repositories"
    __table_args__ = (
        UniqueConstraint("connection_id", "github_repo_id", name="uq_github_conn_repo"),
    )

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    connection_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        ForeignKey("github_connections.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        ForeignKey("auth.users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    github_repo_id: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(255), nullable=False)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    html_url: Mapped[str] = mapped_column(String(500), nullable=False)
    homepage_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)

    is_private: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_fork: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_archived: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_deleted_upstream: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    default_branch: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    primary_language: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    languages: Mapped[Dict[str, int]] = mapped_column(JSONVariant, default=dict, nullable=False)
    topics: Mapped[List[str]] = mapped_column(JSONVariant, default=list, nullable=False)

    stars_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    forks_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    size_kb: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    repo_created_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    repo_updated_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    repo_pushed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    last_commit_sha: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    last_commit_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    recent_commit_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    readme_excerpt: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    readme_sha: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)

    relevance_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    score_breakdown: Mapped[Dict[str, Any]] = mapped_column(JSONVariant, default=dict, nullable=False)
    ai_summary: Mapped[Dict[str, Any]] = mapped_column(JSONVariant, default=dict, nullable=False)

    discovery_category: Mapped[str] = mapped_column(
        String(50), default="discovered", nullable=False
    )  # newly_discovered | recently_changed | recommended | low_signal
    import_status: Mapped[str] = mapped_column(
        String(50), default="pending", nullable=False
    )  # pending | imported | ignored | needs_update | removed
    imported_project_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid,
        ForeignKey("projects.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    manual_override: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    last_synced_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    connection: Mapped["GitHubConnection"] = relationship(back_populates="repositories")
    imported_project: Mapped[Optional["Project"]] = relationship()
