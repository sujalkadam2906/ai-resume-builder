"""GitHub OAuth, Paginated Discovery, Incremental Synchronization, and Profile Import Service."""

import base64
from datetime import datetime, timezone
import hashlib
import logging
import re
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlencode
import uuid

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.config import settings
from backend.app.core.crypto import decrypt_secret, encrypt_secret, sign_oauth_state, verify_oauth_state
from backend.app.models.candidate import CandidateProfile, Project
from backend.app.models.github import GitHubConnection, GitHubRepository
from backend.app.models.resume import JobDescription
from backend.app.schemas.github import (
    GitHubRepoImportRequest,
    GitHubSyncRequest,
    GitHubSyncResponse,
)
from backend.app.services.profile_service import ProfileService
from src.resume_builder.github.relevance import (
    analyze_repository_content,
    compute_repository_relevance,
    sanitize_readme_excerpt,
)

logger = logging.getLogger("resume_builder.services.github")

GITHUB_API_BASE = "https://api.github.com"
GITHUB_OAUTH_AUTHORIZE = "https://github.com/login/oauth/authorize"
GITHUB_OAUTH_TOKEN = "https://github.com/login/oauth/access_token"


class GitHubAuthError(Exception):
    """Raised when GitHub OAuth token is invalid, expired, or revoked."""
    pass


class GitHubRateLimitError(Exception):
    """Raised when GitHub API rate limit is exceeded."""
    def __init__(self, message: str, reset_at: Optional[datetime] = None, remaining: int = 0):
        super().__init__(message)
        self.reset_at = reset_at
        self.remaining = remaining


def _github_headers(token: str) -> Dict[str, str]:
    return {
        "Accept": "application/vnd.github+json",
        "Authorization": f"Bearer {token}",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "FormaCV-SaaS-App",
    }


def _normalize_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _parse_github_dt(val: Optional[str]) -> Optional[datetime]:
    if not val:
        return None
    try:
        return datetime.fromisoformat(val.replace("Z", "+00:00"))
    except ValueError:
        return None


def _parse_next_link(link_header: Optional[str]) -> Optional[str]:
    if not link_header:
        return None
    for part in link_header.split(","):
        if 'rel="next"' in part:
            m = re.search(r"<([^>]+)>", part)
            if m:
                return m.group(1)
    return None


def _slugify_project(name: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9_-]+", "-", name.strip().lower()).strip("-")
    return slug[:90] or f"repo-{uuid.uuid4().hex[:8]}"


class GitHubService:
    """Service managing user-isolated GitHub connections, discovery, and incremental synchronization."""

    @staticmethod
    def is_oauth_configured() -> bool:
        return bool(settings.github_client_id and settings.github_client_secret)

    @staticmethod
    def build_oauth_authorize_url(user_id: uuid.UUID, allow_private: bool = False) -> Tuple[Optional[str], bool]:
        if not GitHubService.is_oauth_configured():
            return None, False
        scope = "read:user repo" if allow_private else "read:user public_repo"
        state = sign_oauth_state(
            {"user_id": str(user_id), "allow_private": bool(allow_private)},
            ttl_seconds=600,
        )
        redirect_uri = settings.github_redirect_uri or f"{settings.frontend_url}/api/v1/github/oauth/callback"
        params = {
            "client_id": settings.github_client_id,
            "redirect_uri": redirect_uri,
            "scope": scope,
            "state": state,
        }
        return f"{GITHUB_OAUTH_AUTHORIZE}?{urlencode(params)}", True

    @staticmethod
    def exchange_oauth_code_and_connect(
        session: Session,
        code: str,
        state: str,
    ) -> GitHubConnection:
        """Verify CSRF state token, exchange code with GitHub, and upsert encrypted connection."""
        state_data = verify_oauth_state(state)
        if not state_data or not state_data.get("user_id"):
            raise ValueError("Invalid or expired OAuth state parameter.")

        user_uuid = uuid.UUID(str(state_data["user_id"]))
        allow_private = bool(state_data.get("allow_private", False))

        if not GitHubService.is_oauth_configured():
            raise ValueError("GitHub OAuth client credentials are not configured on the server.")

        with httpx.Client(timeout=15.0) as client:
            token_resp = client.post(
                GITHUB_OAUTH_TOKEN,
                headers={"Accept": "application/json"},
                data={
                    "client_id": settings.github_client_id,
                    "client_secret": settings.github_client_secret,
                    "code": code,
                    "redirect_uri": settings.github_redirect_uri or None,
                },
            )
            if token_resp.status_code != 200:
                raise ValueError(f"GitHub token exchange failed: HTTP {token_resp.status_code}")
            token_json = token_resp.json()
            if "error" in token_json or not token_json.get("access_token"):
                raise ValueError(token_json.get("error_description") or token_json.get("error") or "OAuth exchange failed.")

            access_token = token_json["access_token"]
            granted_scope = token_json.get("scope", "")

        return GitHubService.connect_with_token(
            session=session,
            user_id=user_uuid,
            access_token=access_token,
            allow_private_repos=allow_private,
            allow_ai_private_analysis=False,
            token_scope=granted_scope,
        )

    @staticmethod
    def connect_with_token(
        session: Session,
        user_id: uuid.UUID,
        access_token: str,
        allow_private_repos: bool = False,
        allow_ai_private_analysis: bool = False,
        token_scope: Optional[str] = None,
    ) -> GitHubConnection:
        """Verify GitHub access token via /user endpoint, encrypt token, and persist connection."""
        clean_token = access_token.strip()
        try:
            with httpx.Client(timeout=15.0) as client:
                resp = client.get(f"{GITHUB_API_BASE}/user", headers=_github_headers(clean_token))
        except httpx.HTTPError as exc:
            raise ValueError(f"Unable to reach GitHub API ({exc.__class__.__name__}). Please retry.") from None

        if resp.status_code == 401:
            raise GitHubAuthError("Invalid or expired GitHub access token.")
        if resp.status_code in (403, 429):
            raise GitHubRateLimitError("GitHub rate limit or permission check blocked user lookup.")
        if resp.status_code != 200:
            raise ValueError(f"GitHub API verification returned HTTP {resp.status_code}.")

        gh_user = resp.json()
        header_scopes = resp.headers.get("X-OAuth-Scopes") or token_scope or ""

        gh_uid = str(gh_user.get("id") or "")
        gh_login = str(gh_user.get("login") or "")
        avatar = gh_user.get("avatar_url")
        if not gh_uid or not gh_login:
            raise ValueError("GitHub API did not return valid user identity.")

        encrypted = encrypt_secret(clean_token)
        existing = session.execute(
            select(GitHubConnection).filter_by(user_id=user_id)
        ).scalar_one_or_none()

        if existing:
            existing.github_user_id = gh_uid
            existing.github_username = gh_login
            existing.avatar_url = avatar
            existing.encrypted_access_token = encrypted
            existing.token_scope = header_scopes
            existing.allow_private_repos = allow_private_repos
            existing.allow_ai_private_analysis = allow_ai_private_analysis
            existing.connection_status = "connected"
            existing.last_sync_error = None
            conn = existing
        else:
            conn = GitHubConnection(
                id=uuid.uuid4(),
                user_id=user_id,
                github_user_id=gh_uid,
                github_username=gh_login,
                avatar_url=avatar,
                encrypted_access_token=encrypted,
                token_scope=header_scopes,
                allow_private_repos=allow_private_repos,
                allow_ai_private_analysis=allow_ai_private_analysis,
                connection_status="connected",
                last_sync_status="idle",
            )
            session.add(conn)

        session.commit()
        session.refresh(conn)
        return conn

    @staticmethod
    def get_connection(session: Session, user_id: uuid.UUID) -> Optional[GitHubConnection]:
        return session.execute(
            select(GitHubConnection).filter_by(user_id=user_id)
        ).scalar_one_or_none()

    @staticmethod
    def update_connection_settings(
        session: Session,
        user_id: uuid.UUID,
        allow_private_repos: Optional[bool] = None,
        allow_ai_private_analysis: Optional[bool] = None,
    ) -> GitHubConnection:
        conn = GitHubService.get_connection(session, user_id)
        if not conn or conn.connection_status == "disconnected":
            raise ValueError("No active GitHub connection found.")
        if allow_private_repos is not None:
            conn.allow_private_repos = allow_private_repos
            if not allow_private_repos:
                conn.allow_ai_private_analysis = False
        if allow_ai_private_analysis is not None:
            conn.allow_ai_private_analysis = allow_ai_private_analysis if conn.allow_private_repos else False
        session.commit()
        session.refresh(conn)
        return conn

    @staticmethod
    def disconnect(session: Session, user_id: uuid.UUID) -> None:
        """Clear encrypted OAuth token and mark connection disconnected (preserving user-approved projects)."""
        conn = GitHubService.get_connection(session, user_id)
        if not conn:
            return
        conn.encrypted_access_token = None
        conn.connection_status = "disconnected"
        conn.sync_cursor_etag = None
        session.commit()

    @staticmethod
    def _check_rate_limit(resp: httpx.Response) -> Tuple[Optional[int], Optional[datetime]]:
        rem_raw = resp.headers.get("X-RateLimit-Remaining")
        reset_raw = resp.headers.get("X-RateLimit-Reset")
        remaining = int(rem_raw) if rem_raw and rem_raw.isdigit() else None
        reset_at = (
            datetime.fromtimestamp(int(reset_raw), tz=timezone.utc)
            if reset_raw and reset_raw.isdigit()
            else None
        )
        if resp.status_code == 401:
            raise GitHubAuthError("GitHub authorization expired or was revoked. Please reconnect GitHub.")
        if resp.status_code in (403, 429) and (remaining == 0 or "rate limit" in resp.text.lower()):
            raise GitHubRateLimitError(
                "GitHub API rate limit reached. Try syncing again after reset.",
                reset_at=reset_at,
                remaining=remaining or 0,
            )
        return remaining, reset_at

    @staticmethod
    def _fetch_paginated_repos(
        client: httpx.Client,
        token: str,
        allow_private: bool,
        max_pages: int = 10,
    ) -> Tuple[List[Dict[str, Any]], Optional[int], Optional[datetime]]:
        visibility = "all" if allow_private else "public"
        next_url: Optional[str] = (
            f"{GITHUB_API_BASE}/user/repos?"
            f"{urlencode({'visibility': visibility, 'affiliation': 'owner,collaborator', 'sort': 'pushed', 'direction': 'desc', 'per_page': 100})}"
        )
        repos: List[Dict[str, Any]] = []
        seen_ids = set()
        remaining: Optional[int] = None
        reset_at: Optional[datetime] = None
        pages_fetched = 0

        while next_url and pages_fetched < max_pages:
            resp = client.get(next_url, headers=_github_headers(token))
            remaining, reset_at = GitHubService._check_rate_limit(resp)
            if resp.status_code != 200:
                raise ValueError(f"GitHub repository listing failed with HTTP {resp.status_code}")

            batch = resp.json()
            if not isinstance(batch, list):
                break

            for r in batch:
                rid = str(r.get("id") or "")
                if not rid or rid in seen_ids:
                    continue
                if r.get("private") and not allow_private:
                    continue
                seen_ids.add(rid)
                repos.append(r)

            pages_fetched += 1
            next_url = _parse_next_link(resp.headers.get("Link"))

        return repos, remaining, reset_at

    @staticmethod
    def _fetch_repo_details(
        client: httpx.Client,
        token: str,
        full_name: str,
    ) -> Tuple[Dict[str, int], str, Optional[str], Optional[str], Optional[datetime], int]:
        """Fetch /languages, /readme, and recent commits count cleanly with graceful fallbacks."""
        headers = _github_headers(token)

        # 1. Languages
        languages: Dict[str, int] = {}
        try:
            lang_resp = client.get(f"{GITHUB_API_BASE}/repos/{full_name}/languages", headers=headers)
            GitHubService._check_rate_limit(lang_resp)
            if lang_resp.status_code == 200 and isinstance(lang_resp.json(), dict):
                languages = lang_resp.json()
        except (GitHubAuthError, GitHubRateLimitError):
            raise
        except Exception:
            pass

        # 2. README
        readme_excerpt = ""
        readme_sha: Optional[str] = None
        try:
            rd_resp = client.get(f"{GITHUB_API_BASE}/repos/{full_name}/readme", headers=headers)
            GitHubService._check_rate_limit(rd_resp)
            if rd_resp.status_code == 200:
                rd_json = rd_resp.json()
                readme_sha = rd_json.get("sha")
                raw_b64 = rd_json.get("content") or ""
                if raw_b64:
                    decoded = base64.b64decode(raw_b64.encode("ascii"), validate=False).decode("utf-8", errors="replace")
                    readme_excerpt = sanitize_readme_excerpt(decoded)
        except (GitHubAuthError, GitHubRateLimitError):
            raise
        except Exception:
            pass

        # 3. Recent commits (up to 15)
        last_commit_sha: Optional[str] = None
        last_commit_at: Optional[datetime] = None
        recent_commit_count = 0
        try:
            cm_resp = client.get(
                f"{GITHUB_API_BASE}/repos/{full_name}/commits",
                headers=headers,
                params={"per_page": 15},
            )
            GitHubService._check_rate_limit(cm_resp)
            if cm_resp.status_code == 200 and isinstance(cm_resp.json(), list):
                commits = cm_resp.json()
                recent_commit_count = len(commits)
                if commits:
                    last_commit_sha = commits[0].get("sha")
                    commit_meta = (commits[0].get("commit") or {}).get("committer") or {}
                    last_commit_at = _parse_github_dt(commit_meta.get("date"))
        except (GitHubAuthError, GitHubRateLimitError):
            raise
        except Exception:
            pass

        return languages, readme_excerpt, readme_sha, last_commit_sha, last_commit_at, recent_commit_count

    @staticmethod
    def sync_repositories(
        session: Session,
        user_id: uuid.UUID,
        req: GitHubSyncRequest,
    ) -> GitHubSyncResponse:
        """
        Incrementally synchronize user repositories from GitHub:
        - Paginates through repositories
        - Detects new, meaningfully updated, unchanged, and deleted upstream repos
        - Preserves user-edited Project descriptions
        - Recomputes transparent multi-signal relevance scores
        """
        conn = GitHubService.get_connection(session, user_id)
        if not conn or conn.connection_status == "disconnected" or not conn.encrypted_access_token:
            raise GitHubAuthError("GitHub account is not connected.")

        token = decrypt_secret(conn.encrypted_access_token)
        if not token:
            conn.connection_status = "expired"
            session.commit()
            raise GitHubAuthError("Stored GitHub authorization could not be decrypted. Please reconnect.")

        # Resolve target role / skills context if profile or JD provided
        target_role = req.target_role
        target_skills: List[str] = []
        existing_profile_projects: List[Dict[str, Any]] = []

        if req.profile_id:
            profile = ProfileService.get_profile_by_id_or_slug(session, req.profile_id, user_id=user_id)
            if profile:
                if not target_role and profile.professional_headline:
                    target_role = profile.professional_headline
                target_skills.extend([s.skill_name for s in profile.skills])
                existing_profile_projects = [
                    {
                        "slug": p.slug,
                        "title": p.title,
                        "links": p.links,
                        "github_repo_id": p.github_repo_id,
                    }
                    for p in profile.projects
                ]

        if req.target_jd_id:
            jd = session.execute(
                select(JobDescription).filter_by(id=req.target_jd_id, user_id=user_id)
            ).scalar_one_or_none()
            if jd:
                target_role = jd.job_title or target_role
                target_skills.extend(jd.extracted_skills or [])

        # Existing repo snapshots
        existing_rows = session.execute(
            select(GitHubRepository).filter_by(connection_id=conn.id)
        ).scalars().all()
        existing_by_gh_id = {str(r.github_repo_id): r for r in existing_rows}

        newly_discovered = 0
        updated_repos = 0
        unchanged_repos = 0
        removed_upstream = 0
        seen_gh_ids = set()
        remaining = None
        reset_at = None

        conn.last_sync_status = "syncing"
        session.flush()

        try:
            with httpx.Client(timeout=15.0) as client:
                remote_repos, remaining, reset_at = GitHubService._fetch_paginated_repos(
                    client, token, allow_private=conn.allow_private_repos
                )

                for raw in remote_repos:
                    gh_repo_id = str(raw["id"])
                    seen_gh_ids.add(gh_repo_id)
                    existing = existing_by_gh_id.get(gh_repo_id)
                    remote_pushed = _parse_github_dt(raw.get("pushed_at"))
                    remote_updated = _parse_github_dt(raw.get("updated_at"))
                    remote_created = _parse_github_dt(raw.get("created_at"))

                    # Determine if meaningful upstream change happened (use pushed_at, description, size)
                    has_meaningful_change = (
                        existing is None
                        or req.force_full
                        or existing.is_deleted_upstream
                        or (_normalize_utc(existing.repo_pushed_at) != _normalize_utc(remote_pushed))
                        or ((existing.description or "") != (raw.get("description") or ""))
                        or (existing.size_kb != int(raw.get("size") or 0))
                    )

                    if not has_meaningful_change and existing is not None:
                        # Still recompute score cleanly against current target role/JD without extra HTTP calls
                        repo_dict = {
                            "name": existing.name,
                            "description": existing.description,
                            "is_fork": existing.is_fork,
                            "is_archived": existing.is_archived,
                            "size_kb": existing.size_kb,
                            "primary_language": existing.primary_language,
                            "languages": existing.languages,
                            "topics": existing.topics,
                            "homepage_url": existing.homepage_url,
                            "html_url": existing.html_url,
                            "readme_excerpt": existing.readme_excerpt,
                            "recent_commit_count": existing.recent_commit_count,
                            "repo_pushed_at": existing.repo_pushed_at,
                        }
                        score, breakdown, category = compute_repository_relevance(
                            repo_dict,
                            target_role=target_role,
                            target_skills=target_skills,
                            existing_projects=[
                                {**ep, "current_github_repo_id": gh_repo_id} for ep in existing_profile_projects
                            ],
                            manual_override=existing.manual_override,
                        )
                        existing.relevance_score = score
                        existing.score_breakdown = breakdown
                        if category != "low_signal" and existing.discovery_category in ("newly_discovered", "recently_changed"):
                            # Keep recommended upgrade if relevant, else preserve recency tag
                            if category == "recommended":
                                existing.discovery_category = "recommended"
                        else:
                            existing.discovery_category = category
                        existing.last_synced_at = datetime.now(timezone.utc)
                        unchanged_repos += 1
                        continue

                    # Fetch detailed languages, README, and recent commit counts for new/changed repos
                    (
                        languages,
                        readme_excerpt,
                        readme_sha,
                        last_commit_sha,
                        last_commit_at,
                        recent_commit_count,
                    ) = GitHubService._fetch_repo_details(client, token, raw["full_name"])

                    repo_payload = {
                        "name": raw["name"],
                        "description": raw.get("description"),
                        "is_fork": bool(raw.get("fork")),
                        "is_archived": bool(raw.get("archived")),
                        "is_private": bool(raw.get("private")),
                        "size_kb": int(raw.get("size") or 0),
                        "primary_language": raw.get("language"),
                        "languages": languages,
                        "topics": raw.get("topics") or [],
                        "homepage_url": raw.get("homepage"),
                        "html_url": raw["html_url"],
                        "readme_excerpt": readme_excerpt,
                        "recent_commit_count": recent_commit_count,
                        "repo_pushed_at": remote_pushed,
                    }

                    score, breakdown, category = compute_repository_relevance(
                        repo_payload,
                        target_role=target_role,
                        target_skills=target_skills,
                        existing_projects=[
                            {**ep, "current_github_repo_id": gh_repo_id} for ep in existing_profile_projects
                        ],
                        manual_override=existing.manual_override if existing else False,
                    )

                    allow_ai_here = (not repo_payload["is_private"]) or conn.allow_ai_private_analysis
                    summary_dict = analyze_repository_content(
                        repo_payload,
                        allow_external_ai=allow_ai_here,
                        target_role=target_role,
                    )

                    now_utc = datetime.now(timezone.utc)
                    if existing is None:
                        cat = "newly_discovered" if category != "low_signal" else "low_signal"
                        new_row = GitHubRepository(
                            id=uuid.uuid4(),
                            connection_id=conn.id,
                            user_id=user_id,
                            github_repo_id=gh_repo_id,
                            full_name=raw["full_name"],
                            name=raw["name"],
                            description=raw.get("description"),
                            html_url=raw["html_url"],
                            homepage_url=raw.get("homepage"),
                            is_private=bool(raw.get("private")),
                            is_fork=bool(raw.get("fork")),
                            is_archived=bool(raw.get("archived")),
                            is_deleted_upstream=False,
                            default_branch=raw.get("default_branch"),
                            primary_language=raw.get("language"),
                            languages=languages,
                            topics=raw.get("topics") or [],
                            stars_count=int(raw.get("stargazers_count") or 0),
                            forks_count=int(raw.get("forks_count") or 0),
                            size_kb=int(raw.get("size") or 0),
                            repo_created_at=remote_created,
                            repo_updated_at=remote_updated,
                            repo_pushed_at=remote_pushed,
                            last_commit_sha=last_commit_sha,
                            last_commit_at=last_commit_at,
                            recent_commit_count=recent_commit_count,
                            readme_excerpt=readme_excerpt,
                            readme_sha=readme_sha,
                            relevance_score=score,
                            score_breakdown=breakdown,
                            ai_summary=summary_dict,
                            discovery_category=cat,
                            import_status="pending",
                            last_synced_at=now_utc,
                        )
                        session.add(new_row)
                        newly_discovered += 1
                    else:
                        existing.full_name = raw["full_name"]
                        existing.name = raw["name"]
                        existing.description = raw.get("description")
                        existing.html_url = raw["html_url"]
                        existing.homepage_url = raw.get("homepage")
                        existing.is_private = bool(raw.get("private"))
                        existing.is_fork = bool(raw.get("fork"))
                        existing.is_archived = bool(raw.get("archived"))
                        existing.is_deleted_upstream = False
                        existing.default_branch = raw.get("default_branch")
                        existing.primary_language = raw.get("language")
                        existing.languages = languages
                        existing.topics = raw.get("topics") or []
                        existing.stars_count = int(raw.get("stargazers_count") or 0)
                        existing.forks_count = int(raw.get("forks_count") or 0)
                        existing.size_kb = int(raw.get("size") or 0)
                        existing.repo_created_at = remote_created
                        existing.repo_updated_at = remote_updated
                        existing.repo_pushed_at = remote_pushed
                        existing.last_commit_sha = last_commit_sha
                        existing.last_commit_at = last_commit_at
                        existing.recent_commit_count = recent_commit_count
                        existing.readme_excerpt = readme_excerpt
                        existing.readme_sha = readme_sha
                        existing.relevance_score = score
                        existing.score_breakdown = breakdown
                        existing.ai_summary = summary_dict
                        existing.discovery_category = "recently_changed" if category != "low_signal" else "low_signal"
                        # If previously imported into profile, flag as needs_update WITHOUT overwriting user edits!
                        if existing.import_status == "imported" and existing.imported_project_id:
                            existing.import_status = "needs_update"
                        existing.last_synced_at = now_utc
                        updated_repos += 1

                # Handle repositories deleted or made inaccessible upstream
                for gh_id, row in existing_by_gh_id.items():
                    if gh_id not in seen_gh_ids and not row.is_deleted_upstream:
                        row.is_deleted_upstream = True
                        if row.import_status == "pending":
                            row.import_status = "removed"
                        removed_upstream += 1

            conn.last_sync_at = datetime.now(timezone.utc)
            conn.last_sync_status = "completed"
            conn.last_sync_error = None
            session.commit()

            total_count = len(existing_by_gh_id) + newly_discovered
            return GitHubSyncResponse(
                status="completed",
                newly_discovered=newly_discovered,
                updated_repos=updated_repos,
                unchanged_repos=unchanged_repos,
                removed_upstream=removed_upstream,
                total_repositories=total_count,
                rate_limit_remaining=remaining,
                rate_limit_reset_at=reset_at,
                message=(
                    f"Synced {total_count} repositories: {newly_discovered} new, "
                    f"{updated_repos} updated, {unchanged_repos} unchanged."
                ),
            )

        except GitHubAuthError as auth_err:
            conn.connection_status = "revoked"
            conn.last_sync_status = "failed"
            conn.last_sync_error = str(auth_err)
            session.commit()
            raise
        except GitHubRateLimitError as rl_err:
            conn.last_sync_status = "rate_limited"
            conn.last_sync_error = str(rl_err)
            session.commit()
            raise
        except Exception as exc:
            conn.last_sync_status = "failed"
            conn.last_sync_error = str(exc)[:500]
            session.commit()
            raise

    @staticmethod
    def list_repositories(
        session: Session,
        user_id: uuid.UUID,
        category: Optional[str] = None,
        import_status: Optional[str] = None,
        search: Optional[str] = None,
    ) -> List[GitHubRepository]:
        stmt = (
            select(GitHubRepository)
            .filter_by(user_id=user_id)
            .order_by(GitHubRepository.relevance_score.desc(), GitHubRepository.repo_pushed_at.desc())
        )
        if category and category != "all":
            stmt = stmt.filter(GitHubRepository.discovery_category == category)
        if import_status and import_status != "all":
            stmt = stmt.filter(GitHubRepository.import_status == import_status)
        rows = session.execute(stmt).scalars().all()
        if search:
            q = search.strip().lower()
            rows = [
                r
                for r in rows
                if q in r.name.lower()
                or q in (r.description or "").lower()
                or q in (r.primary_language or "").lower()
                or any(q in t.lower() for t in (r.topics or []))
            ]
        return rows

    @staticmethod
    def import_repository_to_profile(
        session: Session,
        user_id: uuid.UUID,
        repo_uuid: uuid.UUID,
        req: GitHubRepoImportRequest,
    ) -> Project:
        """Import or explicitly update a reviewed GitHub repository into CandidateProfile.projects."""
        repo = session.execute(
            select(GitHubRepository).filter_by(id=repo_uuid, user_id=user_id)
        ).scalar_one_or_none()
        if not repo:
            raise ValueError("GitHub repository record not found.")

        profile = ProfileService.get_profile_by_id_or_slug(session, req.profile_id, user_id=user_id)
        if not profile or profile.is_synthetic or profile.user_id != user_id:
            raise ValueError("Target candidate profile not found or not writable.")

        summary = repo.ai_summary or {}
        final_title = (req.title or summary.get("suggested_title") or repo.name).strip()
        final_subtitle = (req.subtitle or summary.get("suggested_subtitle") or repo.primary_language or "").strip()
        final_skills = req.skills if req.skills is not None else (summary.get("verified_skills") or [])
        final_bullets = req.bullets if req.bullets is not None else (summary.get("suggested_bullets") or [])
        final_links = req.links if req.links is not None else (
            summary.get("links")
            or ([{"label": "GitHub", "url": repo.html_url}] + ([{"label": "Live Demo", "url": repo.homepage_url}] if repo.homepage_url else []))
        )

        # Check if updating existing imported project
        target_project: Optional[Project] = None
        if repo.imported_project_id:
            target_project = session.execute(
                select(Project).filter_by(id=repo.imported_project_id, profile_id=profile.id)
            ).scalar_one_or_none()

        if target_project and req.overwrite_existing_project:
            target_project.title = final_title
            target_project.subtitle = final_subtitle
            target_project.skills = final_skills
            target_project.bullets = final_bullets
            target_project.links = final_links
            target_project.source_type = "github"
            target_project.github_repo_id = repo.github_repo_id
        elif target_project and not req.overwrite_existing_project:
            # Explicit acknowledgement without overwriting user-edited bullets unless asked
            pass
        else:
            # Avoid slug collision in profile
            base_slug = _slugify_project(repo.name)
            existing_slugs = {p.slug for p in profile.projects}
            final_slug = base_slug
            suffix = 2
            while final_slug in existing_slugs:
                final_slug = f"{base_slug}-{suffix}"
                suffix += 1

            target_project = Project(
                id=uuid.uuid4(),
                profile_id=profile.id,
                slug=final_slug,
                title=final_title,
                subtitle=final_subtitle,
                categories=["GitHub Discovered"],
                skills=final_skills,
                links=final_links,
                bullets=final_bullets,
                metrics=[],
                evidence_source=f"github:{repo.full_name}",
                verification_status="verified",
                source_type="github",
                github_repo_id=repo.github_repo_id,
                display_order=len(profile.projects),
            )
            session.add(target_project)
            session.flush()

        repo.imported_project_id = target_project.id
        repo.import_status = "imported"
        session.commit()
        session.refresh(target_project)
        return target_project
