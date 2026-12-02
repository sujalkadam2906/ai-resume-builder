"""Tests for Resume Studio endpoints: templates, duplicate, delete, theme patch, and AI assist."""

import uuid
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
import pytest

from backend.app.core.auth import AuthenticatedUser, get_current_user
from backend.app.database.base import Base, auth_users
from backend.app.database.session import get_db
from backend.app.main import app
from backend.app.models.candidate import CandidateProfile
from backend.app.models.resume import Resume


USER_A = uuid.uuid4()
USER_B = uuid.uuid4()


def _sample_manifest():
    return {
        "target_company": "Acme Cloud",
        "target_role": "Backend Engineer",
        "model_used": "offline",
        "personal_info": {
            "full_name": "Jordan Patel",
            "display_name": "Jordan Patel",
            "phone": "+1 555-0100",
            "email": "jordan@example.com",
            "location": "Austin, TX",
        },
        "links": {
            "linkedin": {"url": "https://linkedin.com/in/jordan", "display": "LinkedIn"},
            "github": {"url": "https://github.com/jordan", "display": "GitHub"},
        },
        "headline": "Backend Software Engineer",
        "summary": "Worked on Python APIs and backend services with PostgreSQL.",
        "ordered_skills": {"languages": ["Python", "SQL"], "frameworks": ["FastAPI"]},
        "projects": [
            {
                "id": "proj-1",
                "title": "Distributed Queue",
                "subtitle": "Python, Redis",
                "bullets": ["Built an async job queue for worker scheduling."],
                "links": [{"label": "GitHub", "url": "https://github.com/jordan/queue"}],
            }
        ],
        "leadership": [],
        "achievements": [],
        "research_publications": [],
        "certifications": [],
        "education": [
            {
                "degree": "B.S. Computer Science",
                "institution": "State University",
                "duration": "2020 - 2024",
                "cgpa": "3.8",
            }
        ],
        "template_id": "modern_professional",
        "theme_config": {},
        "section_order": ["summary", "skills", "projects", "education"],
    }


@pytest.fixture
def studio_env():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db = SessionLocal()

    db.execute(auth_users.insert().values(id=USER_A))
    db.execute(auth_users.insert().values(id=USER_B))

    prof_a = CandidateProfile(
        id=uuid.uuid4(),
        user_id=USER_A,
        slug="jordan-patel",
        full_name="Jordan Patel",
        display_name="Jordan Patel",
        is_synthetic=False,
    )
    db.add(prof_a)
    db.flush()

    resume_a = Resume(
        id=uuid.uuid4(),
        user_id=USER_A,
        profile_id=prof_a.id,
        resume_title="Jordan — Backend Draft",
        status="draft",
        template_id="modern_professional",
        theme_config={},
        current_version=1,
        editable_manifest=_sample_manifest(),
    )
    db.add(resume_a)
    db.commit()

    current_uid = {"id": USER_A, "email": "jordan@example.com"}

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
    yield client, db, current_uid, resume_a

    app.dependency_overrides.clear()
    db.close()
    Base.metadata.drop_all(bind=engine)


def test_list_curated_templates(studio_env):
    client, _, _, _ = studio_env
    resp = client.get("/api/v1/resumes/templates")
    assert resp.status_code == 200
    templates = resp.json()["templates"]
    ids = {t["id"] for t in templates}
    assert {
        "modern_professional",
        "minimal_ats",
        "executive",
        "technical_engineer",
        "classic_corporate",
        "academic_graduate",
    }.issubset(ids)


def test_patch_theme_duplicate_delete_and_tenant_isolation(studio_env):
    client, _, current_uid, resume_a = studio_env

    # Switch template via PATCH
    patch_resp = client.patch(
        f"/api/v1/resumes/{resume_a.id}",
        json={
            "template_id": "minimal_ats",
            "theme_config": {"accent_hex": "#111827"},
        },
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["template_id"] == "minimal_ats"

    # Duplicate resume into fresh draft
    dup_resp = client.post(f"/api/v1/resumes/{resume_a.id}/duplicate")
    assert dup_resp.status_code == 201
    cloned = dup_resp.json()
    assert cloned["id"] != str(resume_a.id)
    assert "(Copy)" in cloned["resume_title"]
    assert cloned["status"] == "draft"
    assert cloned["template_id"] == "minimal_ats"

    # Tenant isolation: User B cannot duplicate or delete User A's resume
    current_uid["id"] = USER_B
    current_uid["email"] = "other@example.com"
    assert client.post(f"/api/v1/resumes/{resume_a.id}/duplicate").status_code == 404
    assert client.delete(f"/api/v1/resumes/{resume_a.id}").status_code == 404

    # Switch back to User A and delete cloned draft
    current_uid["id"] = USER_A
    del_resp = client.delete(f"/api/v1/resumes/{cloned['id']}")
    assert del_resp.status_code == 204
    assert client.get(f"/api/v1/resumes/{cloned['id']}").status_code == 404


def test_ai_assist_endpoint_returns_preview_without_mutating_resume(studio_env):
    client, _, _, resume_a = studio_env

    resp = client.post(
        f"/api/v1/resumes/{resume_a.id}/ai-assist",
        json={
            "action": "rewrite_bullet",
            "current_text": "Built an async job queue for worker scheduling.",
            "context_role": "Backend Engineer",
            "context_skills": ["Python", "Redis"],
            "jd_keywords": ["distributed", "Python"],
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["original_text"] == "Built an async job queue for worker scheduling."
    assert data["suggestion"]
    assert isinstance(data["alternatives"], list)
    assert any(w in data["factual_warning"].lower() for w in ("fact", "factual", "verify", "review"))

    # Confirm other AI assist actions work cleanly
    sum_resp = client.post(
        f"/api/v1/resumes/{resume_a.id}/ai-assist",
        json={
            "action": "improve_summary",
            "current_text": "Worked on Python APIs and backend services with PostgreSQL.",
            "context_role": "Backend Engineer",
            "jd_keywords": ["FastAPI", "PostgreSQL"],
        },
    )
    assert sum_resp.status_code == 200
    assert sum_resp.json()["suggestion"]

    # Confirm persisted resume bullet was NOT modified silently
    get_resp = client.get(f"/api/v1/resumes/{resume_a.id}")
    assert get_resp.status_code == 200
    saved_bullet = get_resp.json()["editable_manifest"]["projects"][0]["bullets"][0]
    assert saved_bullet == "Built an async job queue for worker scheduling."


def test_studio_hidden_sections_and_all_templates_export(studio_env):
    import io
    from pypdf import PdfReader

    client, _, current_uid, resume_a = studio_env
    manifest = _sample_manifest()
    manifest["certifications"] = ["SecretHiddenCert123"]
    manifest["theme_config"] = {"hidden_sections": ["certifications"]}
    manifest["section_order"] = ["education", "projects", "skills", "summary"]

    # Patch with hidden_sections and custom section_order, then approve and export all 6 templates
    for tmpl_id in (
        "modern_professional",
        "minimal_ats",
        "executive",
        "technical_engineer",
        "classic_corporate",
        "academic_graduate",
    ):
        patch_resp = client.patch(
            f"/api/v1/resumes/{resume_a.id}",
            json={
                "template_id": tmpl_id,
                "theme_config": {"hidden_sections": ["certifications"]},
                "editable_manifest": manifest,
            },
        )
        assert patch_resp.status_code == 200, patch_resp.text

        app_resp = client.post(f"/api/v1/resumes/{resume_a.id}/approve")
        assert app_resp.status_code == 200

        pdf_resp = client.get(f"/api/v1/resumes/{resume_a.id}/export/pdf")
        assert pdf_resp.status_code == 200
        assert pdf_resp.content[:4] == b"%PDF"
        reader = PdfReader(io.BytesIO(pdf_resp.content))
        assert len(reader.pages) == 1
        extracted = reader.pages[0].extract_text() or ""
        assert "SecretHiddenCert123" not in extracted

        docx_resp = client.get(f"/api/v1/resumes/{resume_a.id}/export/docx")
        assert docx_resp.status_code == 200
        assert docx_resp.content[:2] == b"PK"

    # Cross-tenant check on approve & ai-assist & exports
    current_uid["id"] = USER_B
    current_uid["email"] = "intruder@example.com"
    assert client.post(f"/api/v1/resumes/{resume_a.id}/approve").status_code == 404
    assert (
        client.post(
            f"/api/v1/resumes/{resume_a.id}/ai-assist",
            json={"action": "rewrite_bullet", "current_text": "test"},
        ).status_code
        == 404
    )
    assert client.get(f"/api/v1/resumes/{resume_a.id}/export/pdf").status_code == 404
    assert client.get(f"/api/v1/resumes/{resume_a.id}/export/docx").status_code == 404
