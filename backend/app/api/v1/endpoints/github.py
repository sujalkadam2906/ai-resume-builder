"""GitHub OAuth, Discovery, Scoring, Review, and Incremental Sync API endpoints."""

from typing import List, Optional
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import RedirectResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.config import settings
from backend.app.core.auth import AuthenticatedUser, get_current_user
from backend.app.core.rate_limiter import user_rate_limit
from backend.app.database.session import get_db
from backend.app.models.github import GitHubRepository
from backend.app.schemas.github import (
    GitHubConnectionResponse,
    GitHubOAuthStartResponse,
    GitHubRepoActionRequest,
    GitHubRepoImportRequest,
    GitHubRepositoryResponse,
    GitHubSettingsUpdateRequest,
    GitHubStatusResponse,
    GitHubSyncRequest,
    GitHubSyncResponse,
    GitHubTokenConnectRequest,
)
from backend.app.schemas.profile import ProjectResponse
from backend.app.services.github_service import (
    GitHubAuthError,
    GitHubRateLimitError,
    GitHubService,
)
from src.resume_builder.github.relevance import analyze_repository_content, compute_repository_relevance

router = APIRouter(prefix="/github", tags=["GitHub Intelligence"])
public_router = APIRouter(prefix="/github", tags=["GitHub OAuth Callback"])


@public_router.get(
    "/oauth/callback",
    summary="GitHub OAuth callback",
    description="Handles GitHub OAuth redirect with signed CSRF state validation.",
)
def github_oauth_callback(
    code: str = Query(...),
    state: str = Query(...),
    db: Session = Depends(get_db),
):
    try:
        GitHubService.exchange_oauth_code_and_connect(db, code=code, state=state)
        return RedirectResponse(url=f"{settings.frontend_url}/github?connected=1", status_code=302)
    except Exception as exc:
        return RedirectResponse(
            url=f"{settings.frontend_url}/github?error={str(exc)[:120]}",
            status_code=302,
        )


@router.get(
    "/status",
    response_model=GitHubStatusResponse,
    summary="Get GitHub connection status",
)
def get_github_status(
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conn = GitHubService.get_connection(db, current_user.user_uuid)
    is_connected = bool(conn and conn.connection_status in ("connected", "revoked", "expired"))
    counts = {"total": 0, "newly_discovered": 0, "recommended": 0, "imported": 0, "needs_update": 0}
    if conn and conn.connection_status != "disconnected":
        repos = GitHubService.list_repositories(db, current_user.user_uuid)
        counts["total"] = len(repos)
        for r in repos:
            if r.discovery_category == "newly_discovered":
                counts["newly_discovered"] += 1
            if r.discovery_category == "recommended":
                counts["recommended"] += 1
            if r.import_status == "imported":
                counts["imported"] += 1
            if r.import_status == "needs_update":
                counts["needs_update"] += 1

    return GitHubStatusResponse(
        connected=bool(conn and conn.connection_status == "connected"),
        oauth_configured=GitHubService.is_oauth_configured(),
        connection=conn if is_connected else None,
        counts=counts,
    )


@router.get(
    "/oauth/start",
    response_model=GitHubOAuthStartResponse,
    summary="Initialize GitHub OAuth authorization",
)
def start_github_oauth(
    allow_private: bool = Query(False),
    current_user: AuthenticatedUser = Depends(get_current_user),
):
    url, configured = GitHubService.build_oauth_authorize_url(
        user_id=current_user.user_uuid, allow_private=allow_private
    )
    if not configured:
        return GitHubOAuthStartResponse(
            authorize_url=None,
            oauth_configured=False,
            message="GitHub OAuth App credentials are not set on the server. Use a Fine-Grained Personal Access Token or configure GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET.",
        )
    return GitHubOAuthStartResponse(
        authorize_url=url,
        oauth_configured=True,
        message="Redirecting to GitHub for authorization.",
    )


@router.post(
    "/connect/token",
    response_model=GitHubConnectionResponse,
    summary="Connect GitHub via Personal Access Token",
)
def connect_with_pat(
    payload: GitHubTokenConnectRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return GitHubService.connect_with_token(
            session=db,
            user_id=current_user.user_uuid,
            access_token=payload.access_token,
            allow_private_repos=payload.allow_private_repos,
            allow_ai_private_analysis=payload.allow_ai_private_analysis,
        )
    except GitHubAuthError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc))
    except GitHubRateLimitError as exc:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))


@router.patch(
    "/settings",
    response_model=GitHubConnectionResponse,
    summary="Update GitHub privacy and AI consent settings",
)
def update_github_settings(
    payload: GitHubSettingsUpdateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return GitHubService.update_connection_settings(
            db,
            user_id=current_user.user_uuid,
            allow_private_repos=payload.allow_private_repos,
            allow_ai_private_analysis=payload.allow_ai_private_analysis,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc))


@router.delete(
    "/connection",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Disconnect GitHub account",
)
def disconnect_github(
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    GitHubService.disconnect(db, current_user.user_uuid)
    return None


@router.post(
    "/sync",
    response_model=GitHubSyncResponse,
    summary="Synchronize GitHub repositories incrementally",
    dependencies=[Depends(user_rate_limit(max_requests=settings.rate_limit_github_sync_per_minute, window_seconds=60))],
)
def sync_github_repositories(
    payload: GitHubSyncRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return GitHubService.sync_repositories(db, current_user.user_uuid, payload)
    except GitHubAuthError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc))
    except GitHubRateLimitError as exc:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))


@router.get(
    "/repositories",
    response_model=List[GitHubRepositoryResponse],
    summary="List discovered GitHub repositories",
)
def list_github_repositories(
    category: Optional[str] = Query(None),
    import_status: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return GitHubService.list_repositories(
        db,
        user_id=current_user.user_uuid,
        category=category,
        import_status=import_status,
        search=search,
    )


@router.post(
    "/repositories/{repo_id}/review",
    response_model=GitHubRepositoryResponse,
    summary="Analyze or re-score a single GitHub repository",
)
def review_github_repository(
    repo_id: uuid.UUID,
    payload: GitHubRepoActionRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    repo = db.execute(
        select(GitHubRepository).filter_by(id=repo_id, user_id=current_user.user_uuid)
    ).scalar_one_or_none()
    if not repo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Repository not found.")

    conn = GitHubService.get_connection(db, current_user.user_uuid)
    if payload.manual_override is not None:
        repo.manual_override = payload.manual_override

    repo_dict = {
        "name": repo.name,
        "description": repo.description,
        "is_fork": repo.is_fork,
        "is_archived": repo.is_archived,
        "is_private": repo.is_private,
        "size_kb": repo.size_kb,
        "primary_language": repo.primary_language,
        "languages": repo.languages,
        "topics": repo.topics,
        "homepage_url": repo.homepage_url,
        "html_url": repo.html_url,
        "readme_excerpt": repo.readme_excerpt,
        "recent_commit_count": repo.recent_commit_count,
        "repo_pushed_at": repo.repo_pushed_at,
    }
    score, breakdown, category = compute_repository_relevance(
        repo_dict, target_role=payload.target_role, manual_override=repo.manual_override
    )
    allow_ai = (not repo.is_private) or bool(conn and conn.allow_ai_private_analysis)
    summary = analyze_repository_content(repo_dict, allow_external_ai=allow_ai, target_role=payload.target_role)

    repo.relevance_score = score
    repo.score_breakdown = breakdown
    repo.discovery_category = category
    repo.ai_summary = summary
    db.commit()
    db.refresh(repo)
    return repo


@router.post(
    "/repositories/{repo_id}/import",
    response_model=ProjectResponse,
    summary="Import reviewed GitHub repository into candidate profile",
)
def import_github_repository(
    repo_id: uuid.UUID,
    payload: GitHubRepoImportRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        return GitHubService.import_repository_to_profile(
            db, user_id=current_user.user_uuid, repo_uuid=repo_id, req=payload
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))


@router.post(
    "/repositories/{repo_id}/ignore",
    response_model=GitHubRepositoryResponse,
    summary="Ignore a discovered repository",
)
def ignore_github_repository(
    repo_id: uuid.UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    repo = db.execute(
        select(GitHubRepository).filter_by(id=repo_id, user_id=current_user.user_uuid)
    ).scalar_one_or_none()
    if not repo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Repository not found.")
    repo.import_status = "ignored"
    db.commit()
    db.refresh(repo)
    return repo


@router.post(
    "/repositories/{repo_id}/unlink",
    response_model=GitHubRepositoryResponse,
    summary="Mark repository as unimported (detached from profile)",
)
def unlink_github_repository(
    repo_id: uuid.UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    repo = db.execute(
        select(GitHubRepository).filter_by(id=repo_id, user_id=current_user.user_uuid)
    ).scalar_one_or_none()
    if not repo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Repository not found.")
    repo.import_status = "pending"
    repo.imported_project_id = None
    db.commit()
    db.refresh(repo)
    return repo
