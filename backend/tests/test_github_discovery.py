"""Tests for GitHub OAuth/Token connection, paginated discovery, incremental sync, scoring, and tenant isolation."""

from datetime import datetime, timedelta, timezone
import uuid
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
import pytest

from backend.app.core.auth import AuthenticatedUser, get_current_user
from backend.app.core.crypto import encrypt_secret, decrypt_secret, sign_oauth_state, verify_oauth_state
from backend.app.database.base import Base, auth_users
from backend.app.database.session import get_db
from backend.app.main import app
from backend.app.models.candidate import CandidateProfile, Project
from backend.app.models.github import GitHubConnection, GitHubRepository
from src.resume_builder.github.relevance import compute_repository_relevance, analyze_repository_content


USER_A = uuid.uuid4()
USER_B = uuid.uuid4()


@pytest.fixture
def github_test_env():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db = SessionLocal()
    db.execute(auth_users.insert().values(id=USER_A))
    db.execute(auth_users.insert().values(id=USER_B))

    prof_a = CandidateProfile(
        id=uuid.uuid4(),
        user_id=USER_A,
        slug="user-a-dev",
        full_name="Alice Engineer",
        display_name="ALICE ENGINEER",
        professional_headline="Full Stack Python & React Engineer",
        is_synthetic=False,
    )
    prof_b = CandidateProfile(
        id=uuid.uuid4(),
        user_id=USER_B,
        slug="user-b-dev",
        full_name="Bob Developer",
        display_name="BOB DEVELOPER",
        is_synthetic=False,
    )
    db.add_all([prof_a, prof_b])
    db.commit()

    current_uid = {"id": USER_A, "email": "alice@example.com"}

    def _override_db():
        yield db

    def _override_user():
        return AuthenticatedUser(
            user_id=str(current_uid["id"]),
            email=current_uid["email"],
            is_authenticated=True,
        )

    app.dependency_overrides[get_db] = _override_db
    app.dependency_overrides[get_current_user] = _override_user

    client = TestClient(app)
    yield client, db, current_uid, prof_a, prof_b

    app.dependency_overrides.clear()
    db.close()
    Base.metadata.drop_all(bind=engine)


def test_crypto_encryption_and_oauth_state():
    secret = "gho_superSecretToken12345"
    cipher = encrypt_secret(secret)
    assert cipher != secret
    assert secret not in cipher
    assert decrypt_secret(cipher) == secret

    state = sign_oauth_state({"user_id": str(USER_A), "allow_private": True})
    parsed = verify_oauth_state(state)
    assert parsed is not None
    assert parsed["user_id"] == str(USER_A)
    assert parsed["allow_private"] is True
    assert verify_oauth_state(state + "tamper") is None


def test_relevance_scoring_and_exclusions():
    now = datetime.now(timezone.utc).isoformat()
    old = (datetime.now(timezone.utc) - timedelta(days=400)).isoformat()

    strong_repo = {
        "name": "distributed-kv-store",
        "description": "Fault-tolerant Raft key-value store in Go and FastAPI",
        "is_fork": False,
        "is_archived": False,
        "size_kb": 1400,
        "primary_language": "Go",
        "languages": {"Go": 45000, "Python": 12000},
        "topics": ["distributed-systems", "fastapi", "postgresql"],
        "homepage_url": "https://kv-demo.dev",
        "html_url": "https://github.com/alice/distributed-kv-store",
        "readme_excerpt": "# Distributed KV Store\n" + ("Architecture benchmarks and endpoints. " * 25),
        "recent_commit_count": 12,
        "repo_pushed_at": now,
    }
    fork_practice = {
        "name": "leetcode-practice",
        "description": "",
        "is_fork": True,
        "is_archived": False,
        "size_kb": 2,
        "primary_language": "Python",
        "languages": {"Python": 500},
        "topics": [],
        "homepage_url": "",
        "html_url": "https://github.com/alice/leetcode-practice",
        "readme_excerpt": "",
        "recent_commit_count": 0,
        "repo_pushed_at": old,
    }

    score_a, bd_a, cat_a = compute_repository_relevance(
        strong_repo, target_role="Backend Engineer", target_skills=["Go", "FastAPI", "PostgreSQL"]
    )
    score_b, bd_b, cat_b = compute_repository_relevance(
        fork_practice, target_role="Backend Engineer", target_skills=["Go", "FastAPI"]
    )

    assert score_a > score_b + 35
    assert cat_a in ("recommended", "recently_changed")
    assert cat_b == "low_signal"
    assert "fork_without_originality" in bd_b["flags"]
    assert "practice_or_tutorial" in bd_b["flags"]

    # Manual override rescues deprioritized repo
    score_b_ov, _, cat_b_ov = compute_repository_relevance(fork_practice, manual_override=True)
    assert score_b_ov > score_b
    assert cat_b_ov != "low_signal"


def test_private_repo_ai_consent_gate():
    private_repo = {
        "name": "secret-fintech-engine",
        "description": "Internal ledger API",
        "is_private": True,
        "primary_language": "Python",
        "languages": {"Python": 10000},
        "html_url": "https://github.com/alice/secret-fintech-engine",
        "readme_excerpt": "Internal private service with FastAPI and Redis.",
    }
    # When external AI is forbidden for private repo, deterministic mode MUST be used
    res = analyze_repository_content(private_repo, allow_external_ai=False)
    assert res["analysis_mode"] == "deterministic_grounded"
    assert len(res["suggested_bullets"]) >= 1


def test_github_sync_pagination_incremental_and_tenant_isolation(github_test_env, monkeypatch):
    client, db, current_uid, prof_a, _ = github_test_env

    # Mock GitHub HTTP responses across 2 pages
    page1 = [
        {
            "id": 101,
            "name": "ai-resume-saas",
            "full_name": "alice/ai-resume-saas",
            "description": "Full-stack React & FastAPI resume SaaS",
            "html_url": "https://github.com/alice/ai-resume-saas",
            "homepage": "https://formacv.app",
            "private": False,
            "fork": False,
            "archived": False,
            "default_branch": "main",
            "language": "TypeScript",
            "topics": ["react", "fastapi", "postgresql"],
            "stargazers_count": 12,
            "forks_count": 2,
            "size": 850,
            "created_at": "2026-01-10T10:00:00Z",
            "updated_at": "2026-11-20T10:00:00Z",
            "pushed_at": "2026-11-20T10:00:00Z",
        }
    ]
    page2 = [
        {
            "id": 102,
            "name": "hello-world",
            "full_name": "alice/hello-world",
            "description": None,
            "html_url": "https://github.com/alice/hello-world",
            "homepage": None,
            "private": True,
            "fork": True,
            "archived": False,
            "default_branch": "main",
            "language": "Python",
            "topics": [],
            "stargazers_count": 0,
            "forks_count": 0,
            "size": 1,
            "created_at": "2025-01-10T10:00:00Z",
            "updated_at": "2025-01-11T10:00:00Z",
            "pushed_at": "2025-01-11T10:00:00Z",
        }
    ]

    class FakeResp:
        def __init__(self, status_code, json_data, headers=None, text=""):
            self.status_code = status_code
            self._json = json_data
            self.headers = headers or {"X-RateLimit-Remaining": "4999"}
            self.text = text

        def json(self):
            return self._json

    calls = {"details": 0}

    class FakeClient:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def get(self, url, headers=None, params=None):
            if url == "https://api.github.com/user":
                return FakeResp(200, {"id": 999, "login": "alice-gh", "avatar_url": "https://avatars.githubusercontent.com/u/999"}, {"X-OAuth-Scopes": "public_repo"})
            if "page=2" in url:
                return FakeResp(200, page2, {"X-RateLimit-Remaining": "4997"})
            if "user/repos" in url:
                return FakeResp(200, page1, {"Link": '<https://api.github.com/user/repos?page=2>; rel="next"', "X-RateLimit-Remaining": "4998"})
            if url.endswith("/languages"):
                calls["details"] += 1
                return FakeResp(200, {"TypeScript": 30000, "Python": 20000})
            if url.endswith("/readme"):
                import base64
                b64 = base64.b64encode(b"# FormaCV\nBuilt with FastAPI and React 18.\n").decode("ascii")
                return FakeResp(200, {"sha": "abc123", "content": b64})
            if url.endswith("/commits"):
                return FakeResp(200, [{"sha": "commit1", "commit": {"committer": {"date": "2026-11-20T10:00:00Z"}}}])
            return FakeResp(404, {})

    monkeypatch.setattr("backend.app.services.github_service.httpx.Client", FakeClient)

    # 1. Connect via token (allow_private=False -> repo 102 private must be excluded!)
    conn_resp = client.post(
        "/api/v1/github/connect/token",
        json={"access_token": "ghp_test_token_1234567890", "allow_private_repos": False},
    )
    assert conn_resp.status_code == 200
    assert "encrypted_access_token" not in conn_resp.json()
    assert conn_resp.json()["github_username"] == "alice-gh"

    # 2. Initial sync
    sync1 = client.post("/api/v1/github/sync", json={"profile_id": "user-a-dev"})
    assert sync1.status_code == 200
    s1_data = sync1.json()
    assert s1_data["newly_discovered"] == 1  # Private repo 102 skipped cleanly!
    assert s1_data["total_repositories"] == 1
    assert calls["details"] == 1

    # 3. Incremental sync with no upstream changes -> 0 extra detail fetches!
    sync2 = client.post("/api/v1/github/sync", json={"profile_id": "user-a-dev"})
    assert sync2.status_code == 200
    assert sync2.json()["unchanged_repos"] == 1
    assert sync2.json()["newly_discovered"] == 0
    assert calls["details"] == 1

    # 4. Import into user's profile with custom edited bullets
    repos = client.get("/api/v1/github/repositories").json()
    repo_uuid = repos[0]["id"]
    imp_resp = client.post(
        f"/api/v1/github/repositories/{repo_uuid}/import",
        json={
            "profile_id": "user-a-dev",
            "title": "FormaCV Custom Title",
            "bullets": ["Custom user-authored bullet with verified 99% accuracy."],
        },
    )
    assert imp_resp.status_code == 200
    proj_id = imp_resp.json()["id"]

    # 5. Simulate upstream push -> incremental sync marks needs_update WITHOUT overwriting user edits!
    page1[0]["pushed_at"] = "2026-12-01T12:00:00Z"
    sync3 = client.post("/api/v1/github/sync", json={"profile_id": "user-a-dev"})
    assert sync3.status_code == 200
    assert sync3.json()["updated_repos"] == 1

    repos_after = client.get("/api/v1/github/repositories").json()
    assert repos_after[0]["import_status"] == "needs_update"
    user_proj = db.execute(select(Project).filter_by(id=uuid.UUID(proj_id))).scalar_one()
    assert user_proj.bullets == ["Custom user-authored bullet with verified 99% accuracy."]

    # 6. Multi-tenant isolation: Switch to USER_B -> cannot see USER_A's GitHub status or repos!
    current_uid["id"] = USER_B
    current_uid["email"] = "bob@example.com"
    assert client.get("/api/v1/github/status").json()["connected"] is False
    assert client.get("/api/v1/github/repositories").json() == []
    assert client.post(f"/api/v1/github/repositories/{repo_uuid}/ignore").status_code == 404

    # 7. Disconnect USER_A cleanly clears token
    current_uid["id"] = USER_A
    assert client.delete("/api/v1/github/connection").status_code == 204
    assert client.get("/api/v1/github/status").json()["connected"] is False
