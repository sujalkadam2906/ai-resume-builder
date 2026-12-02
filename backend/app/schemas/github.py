"""Pydantic schemas for GitHub account connection, discovery, review, and incremental sync."""

from datetime import datetime
from typing import Any, Dict, List, Optional
import uuid
from pydantic import BaseModel, ConfigDict, Field


class GitHubConnectionResponse(BaseModel):
    """Public-safe representation of a user's GitHub connection (never includes OAuth token)."""

    id: uuid.UUID
    user_id: uuid.UUID
    github_user_id: str
    github_username: str
    avatar_url: Optional[str] = None
    token_scope: Optional[str] = None
    allow_private_repos: bool = False
    allow_ai_private_analysis: bool = False
    connection_status: str
    last_sync_at: Optional[datetime] = None
    last_sync_status: Optional[str] = None
    last_sync_error: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class GitHubStatusResponse(BaseModel):
    connected: bool
    oauth_configured: bool
    connection: Optional[GitHubConnectionResponse] = None
    counts: Dict[str, int] = Field(default_factory=dict)


class GitHubOAuthStartResponse(BaseModel):
    authorize_url: Optional[str] = None
    oauth_configured: bool
    message: str


class GitHubTokenConnectRequest(BaseModel):
    access_token: str = Field(..., min_length=10, max_length=500, description="GitHub Personal Access Token")
    allow_private_repos: bool = False
    allow_ai_private_analysis: bool = False


class GitHubSettingsUpdateRequest(BaseModel):
    allow_private_repos: Optional[bool] = None
    allow_ai_private_analysis: Optional[bool] = None


class GitHubSyncRequest(BaseModel):
    target_role: Optional[str] = Field(None, max_length=200)
    target_jd_id: Optional[uuid.UUID] = None
    profile_id: Optional[str] = None
    force_full: bool = False


class GitHubSyncResponse(BaseModel):
    status: str
    newly_discovered: int = 0
    updated_repos: int = 0
    unchanged_repos: int = 0
    removed_upstream: int = 0
    total_repositories: int = 0
    rate_limit_remaining: Optional[int] = None
    rate_limit_reset_at: Optional[datetime] = None
    message: str


class GitHubRepositoryResponse(BaseModel):
    id: uuid.UUID
    github_repo_id: str
    full_name: str
    name: str
    description: Optional[str] = None
    html_url: str
    homepage_url: Optional[str] = None
    is_private: bool
    is_fork: bool
    is_archived: bool
    is_deleted_upstream: bool
    primary_language: Optional[str] = None
    languages: Dict[str, int] = Field(default_factory=dict)
    topics: List[str] = Field(default_factory=list)
    stars_count: int
    forks_count: int
    size_kb: int
    repo_created_at: Optional[datetime] = None
    repo_updated_at: Optional[datetime] = None
    repo_pushed_at: Optional[datetime] = None
    last_commit_sha: Optional[str] = None
    last_commit_at: Optional[datetime] = None
    recent_commit_count: int
    readme_excerpt: Optional[str] = None
    relevance_score: float
    score_breakdown: Dict[str, Any] = Field(default_factory=dict)
    ai_summary: Dict[str, Any] = Field(default_factory=dict)
    discovery_category: str
    import_status: str
    imported_project_id: Optional[uuid.UUID] = None
    manual_override: bool
    last_synced_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)


class GitHubRepoImportRequest(BaseModel):
    profile_id: str = Field(..., description="Target candidate profile slug or UUID")
    title: Optional[str] = Field(None, max_length=255)
    subtitle: Optional[str] = Field(None, max_length=255)
    skills: Optional[List[str]] = None
    bullets: Optional[List[str]] = None
    links: Optional[List[Dict[str, str]]] = None
    overwrite_existing_project: bool = False


class GitHubRepoActionRequest(BaseModel):
    manual_override: Optional[bool] = None
    target_role: Optional[str] = None
