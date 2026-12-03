"""Comprehensive tests for AI Cover Letter Generator: API, AI fallbacks, tenant isolation, edits & A4 PDF export."""

import io
import json
import uuid
import pypdf
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend.app.core.auth import AuthenticatedUser, get_current_user
from backend.app.database.base import Base, auth_users
from backend.app.database.session import get_db
from backend.app.main import app
from backend.app.models.candidate import CandidateProfile, Education, Experience
from backend.app.models.resume import Resume


USER_A = uuid.uuid4()
USER_B = uuid.uuid4()

SAMPLE_JD = """
Company: Stripe
Job Title: Backend Engineer

Responsibilities:
- Design and build high-throughput backend APIs using Python, FastAPI, and PostgreSQL.
- Architect resilient asynchronous worker pipelines with Redis.
- Collaborate with engineering teams through thorough code reviews.

Requirements:
- Strong proficiency in Python, SQL, and REST API design.
- Experience with Docker or Kubernetes is a plus.
"""


def _sample_manifest(full_name: str = "Jordan Patel", email: str = "jordan@example.com"):
    return {
        "target_company": "Acme Cloud",
        "target_role": "Backend Engineer",
        "model_used": "offline",
        "personal_info": {
            "full_name": full_name,
            "display_name": full_name,
            "phone": "+1 555-0100",
            "email": email,
            "location": "Austin, TX",
        },
        "links": {
            "linkedin": {"url": "https://linkedin.com/in/jordan", "display": "linkedin.com/in/jordan"},
            "github": {"url": "https://github.com/jordan", "display": "github.com/jordan"},
        },
        "headline": "Backend Software Engineer",
        "summary": "Worked on Python APIs and backend services with PostgreSQL.",
        "ordered_skills": {"languages": ["Python", "SQL"], "frameworks": ["FastAPI", "Redis"]},
        "projects": [
            {
                "id": "proj-1",
                "title": "Distributed Queue",
                "subtitle": "Python, FastAPI, Redis",
                "bullets": ["Built an async job queue for worker scheduling using FastAPI and Redis."],
                "links": [{"label": "GitHub", "url": "https://github.com/jordan/queue"}],
            },
            {
                "id": "proj-2",
                "title": "SQL Query Profiler",
                "subtitle": "PostgreSQL, Python",
                "bullets": ["Automated index diagnostics reducing query latency on analytics tables."],
                "links": [],
            },
        ],
        "leadership": [],
        "achievements": [],
        "research_publications": [],
        "certifications": ["AWS Certified Cloud Practitioner"],
        "education": [
            {
                "degree": "B.S. Computer Science",
                "institution": "State University",
                "duration": "2020 - 2024",
                "cgpa": "3.8 / 4.0",
            }
        ],
        "template_id": "modern_professional",
        "theme_config": {},
        "section_order": ["summary", "skills", "projects", "education"],
    }


@pytest.fixture
def cover_letter_env():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db = SessionLocal()

    user_a = uuid.uuid4()
    user_b = uuid.uuid4()
    db.execute(auth_users.insert().values(id=user_a))
    db.execute(auth_users.insert().values(id=user_b))

    # Fresher profile + resume for USER_A
    prof_fresher = CandidateProfile(
        id=uuid.uuid4(),
        user_id=user_a,
        slug="jordan-fresher",
        full_name="Jordan Patel",
        display_name="Jordan Patel",
        email="jordan@example.com",
        is_synthetic=False,
    )
    db.add(prof_fresher)
    db.flush()
    db.add(
        Education(
            id=uuid.uuid4(),
            profile_id=prof_fresher.id,
            degree="B.S. Computer Science",
            institution="State University",
            duration="2021 - 2025",
            start_year=2021,
            end_year=2025,
        )
    )

    resume_fresher = Resume(
        id=uuid.uuid4(),
        user_id=user_a,
        profile_id=prof_fresher.id,
        resume_title="Jordan — Backend Fresher",
        status="approved",
        template_id="modern_professional",
        theme_config={},
        current_version=1,
        editable_manifest=_sample_manifest("Jordan Patel", "jordan@example.com"),
    )
    db.add(resume_fresher)

    # Experienced profile + resume for USER_A
    prof_exp = CandidateProfile(
        id=uuid.uuid4(),
        user_id=user_a,
        slug="jordan-exp",
        full_name="Elena Brooks",
        display_name="Elena Brooks",
        email="elena@example.com",
        is_synthetic=False,
    )
    db.add(prof_exp)
    db.flush()
    db.add(
        Experience(
            id=uuid.uuid4(),
            profile_id=prof_exp.id,
            role="Software Engineer",
            organization="CloudScale Inc.",
            duration="2022 - Present",
            bullets=["Scaled FastAPI microservices and PostgreSQL pipelines in production."],
        )
    )
    resume_exp = Resume(
        id=uuid.uuid4(),
        user_id=user_a,
        profile_id=prof_exp.id,
        resume_title="Elena — Senior Backend",
        status="draft",
        template_id="executive",
        theme_config={},
        current_version=1,
        editable_manifest=_sample_manifest("Elena Brooks", "elena@example.com"),
    )
    db.add(resume_exp)

    # USER_B profile + resume
    prof_b = CandidateProfile(
        id=uuid.uuid4(),
        user_id=user_b,
        slug="other-user",
        full_name="Other User",
        display_name="Other User",
        is_synthetic=False,
    )
    db.add(prof_b)
    db.flush()
    resume_b = Resume(
        id=uuid.uuid4(),
        user_id=user_b,
        profile_id=prof_b.id,
        resume_title="Other User Resume",
        status="approved",
        template_id="classic_corporate",
        theme_config={},
        current_version=1,
        editable_manifest=_sample_manifest("Other User", "other@example.com"),
    )
    db.add(resume_b)
    db.commit()

    current_uid = {"id": user_a, "email": "jordan@example.com"}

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
    yield {
        "client": client,
        "db": db,
        "current_uid": current_uid,
        "user_a": user_a,
        "user_b": user_b,
        "resume_fresher": resume_fresher,
        "resume_exp": resume_exp,
        "resume_b": resume_b,
    }

    app.dependency_overrides.clear()
    db.close()
    Base.metadata.drop_all(bind=engine)


def test_cover_letter_requires_authentication(cover_letter_env):
    from backend.app.config import settings

    client = cover_letter_env["client"]
    resume_id = str(cover_letter_env["resume_fresher"].id)

    saved_override = app.dependency_overrides.pop(get_current_user, None)
    orig_req = settings.require_auth
    orig_bypass = settings.allow_dev_auth_bypass
    try:
        settings.require_auth = True
        settings.allow_dev_auth_bypass = False
        r_list = client.get("/api/v1/cover-letters")
        r_gen = client.post(
            "/api/v1/cover-letters/generate",
            json={"resume_id": resume_id, "raw_jd_text": SAMPLE_JD},
        )
        assert r_list.status_code == 401
        assert r_gen.status_code == 401
    finally:
        settings.require_auth = orig_req
        settings.allow_dev_auth_bypass = orig_bypass
        if saved_override is not None:
            app.dependency_overrides[get_current_user] = saved_override


def test_generate_cover_letter_success_and_tone_adaptation(cover_letter_env, monkeypatch):
    from src.resume_builder.ai.provider_manager import ProviderManager

    # Force clean deterministic mode for predictable assertions
    monkeypatch.setattr(ProviderManager, "get_priority_chain", lambda self, requested=None: [])

    client = cover_letter_env["client"]
    resume_fresher = cover_letter_env["resume_fresher"]
    resume_exp = cover_letter_env["resume_exp"]

    # 1. Fresher candidate generation
    resp = client.post(
        "/api/v1/cover-letters/generate",
        json={
            "resume_id": str(resume_fresher.id),
            "raw_jd_text": SAMPLE_JD,
        },
    )
    assert resp.status_code == 201, resp.text
    data = resp.json()

    assert data["company_name"] == "Stripe"
    assert data["job_title"] == "Backend Engineer"
    assert data["recipient_name"] == "Hiring Manager"
    assert data["matched_highlights"]["experience_level"] == "fresher"
    assert set(["Python", "SQL", "FastAPI", "Redis"]).issubset(set(data["matched_highlights"]["matched_skills"]))
    assert "Distributed Queue" in data["matched_highlights"]["highlighted_projects"]
    assert "Jordan Patel" in data["effective_content"]
    assert "Application for Backend Engineer" in data["structured_sections"]["subject"]
    assert "[" not in data["effective_content"]  # No placeholder brackets

    # Unverified skills like Kubernetes should be surfaced as warning, never claimed as possessed experience
    assert any("unverified skills" in w.lower() for w in data["warnings"])

    # 2. Experienced candidate generation
    resp_exp = client.post(
        "/api/v1/cover-letters/generate",
        json={
            "resume_id": str(resume_exp.id),
            "raw_jd_text": SAMPLE_JD,
            "company_name": "Anthropic",
            "job_title": "Staff Backend Engineer",
        },
    )
    assert resp_exp.status_code == 201
    exp_data = resp_exp.json()
    assert exp_data["matched_highlights"]["experience_level"] == "experienced"
    assert "CloudScale Inc." in exp_data["effective_content"]
    assert "Anthropic" in exp_data["company_name"]


def test_invalid_jd_and_missing_or_foreign_resume_rejected(cover_letter_env):
    client = cover_letter_env["client"]
    resume_b = cover_letter_env["resume_b"]

    # Too short / invalid JD -> 422
    r_bad_jd = client.post(
        "/api/v1/cover-letters/generate",
        json={
            "resume_id": str(cover_letter_env["resume_fresher"].id),
            "raw_jd_text": "Need dev",
        },
    )
    assert r_bad_jd.status_code == 422

    # Nonexistent resume -> 404
    r_missing = client.post(
        "/api/v1/cover-letters/generate",
        json={"resume_id": str(uuid.uuid4()), "raw_jd_text": SAMPLE_JD},
    )
    assert r_missing.status_code == 404

    # Foreign user's resume -> 404 (never falls back to demo/synthetic data)
    r_foreign = client.post(
        "/api/v1/cover-letters/generate",
        json={"resume_id": str(resume_b.id), "raw_jd_text": SAMPLE_JD},
    )
    assert r_foreign.status_code == 404


def test_ai_malformed_timeout_and_valid_json_handling(cover_letter_env, monkeypatch):
    from src.resume_builder.ai.provider_manager import ProviderManager

    client = cover_letter_env["client"]
    resume_id = str(cover_letter_env["resume_fresher"].id)

    # Case A: Malformed AI JSON -> safe deterministic fallback
    class MalformedProvider:
        name = "mock_malformed"

        def generate_raw_text(self, prompt: str) -> str:
            return "Here is your cover letter: NOT VALID JSON"

    monkeypatch.setattr(ProviderManager, "get_priority_chain", lambda self, req=None: [MalformedProvider()])
    r_malformed = client.post(
        "/api/v1/cover-letters/generate",
        json={"resume_id": resume_id, "raw_jd_text": SAMPLE_JD},
    )
    assert r_malformed.status_code == 201
    assert r_malformed.json()["model_used"] == "offline_deterministic"

    # Case B: Provider timeout / exception -> safe deterministic fallback
    class TimeoutProvider:
        name = "mock_timeout"

        def generate_raw_text(self, prompt: str) -> str:
            raise TimeoutError("AI request timed out")

    monkeypatch.setattr(ProviderManager, "get_priority_chain", lambda self, req=None: [TimeoutProvider()])
    r_timeout = client.post(
        "/api/v1/cover-letters/generate",
        json={"resume_id": resume_id, "raw_jd_text": SAMPLE_JD},
    )
    assert r_timeout.status_code == 201
    assert r_timeout.json()["model_used"] == "offline_deterministic"

    # Case C: AI returns placeholder brackets -> rejected by verification guard -> falls back cleanly
    class PlaceholderProvider:
        name = "mock_placeholder"

        def generate_raw_text(self, prompt: str) -> str:
            return json.dumps(
                {
                    "opening": "I am writing to apply for the role at [Company Name] with great enthusiasm for your mission.",
                    "body_paragraphs": [
                        "Through Distributed Queue using Python, FastAPI, and Redis, I built scalable scheduling pipelines for workloads and reliability.",
                        "My SQL Query Profiler experience in PostgreSQL and Python demonstrates solid analytical debugging skills for backend teams.",
                    ],
                    "value_proposition": "I bring disciplined execution and clear collaboration to backend engineering workflows.",
                    "closing": "Thank you for your time and consideration of my application.",
                }
            )

    monkeypatch.setattr(ProviderManager, "get_priority_chain", lambda self, req=None: [PlaceholderProvider()])
    r_placeholder = client.post(
        "/api/v1/cover-letters/generate",
        json={"resume_id": resume_id, "raw_jd_text": SAMPLE_JD},
    )
    assert r_placeholder.status_code == 201
    assert r_placeholder.json()["model_used"] == "offline_deterministic"
    assert "[Company Name]" not in r_placeholder.json()["effective_content"]

    # Case D: Valid verified JSON from AI provider
    class GoodAIProvider:
        name = "gemini"

        def generate_raw_text(self, prompt: str) -> str:
            return json.dumps(
                {
                    "opening": "I am writing to apply for the Backend Engineer role at Stripe, bringing hands-on Python, FastAPI, and SQL engineering experience.",
                    "body_paragraphs": [
                        "In my Distributed Queue project, I designed an asynchronous job queue using Python, FastAPI, and Redis to schedule worker workloads reliably.",
                        "Additionally, building the SQL Query Profiler with PostgreSQL sharpened my database diagnostics and API performance engineering focus.",
                    ],
                    "value_proposition": "I would bring thoughtful engineering ownership, readable code, and steady reliability to Stripe's backend systems.",
                    "closing": "Thank you for your time and consideration; I welcome discussing my background further.",
                }
            )

    monkeypatch.setattr(ProviderManager, "get_priority_chain", lambda self, req=None: [GoodAIProvider()])
    r_good = client.post(
        "/api/v1/cover-letters/generate",
        json={"resume_id": resume_id, "raw_jd_text": SAMPLE_JD},
    )
    assert r_good.status_code == 201
    assert r_good.json()["model_used"] == "gemini"
    assert "Distributed Queue" in r_good.json()["effective_content"]


def test_edit_paragraph_assist_regenerate_isolation_and_pdf_export(cover_letter_env, monkeypatch):
    from src.resume_builder.ai.provider_manager import ProviderManager

    monkeypatch.setattr(ProviderManager, "get_priority_chain", lambda self, req=None: [])
    client = cover_letter_env["client"]
    current_uid = cover_letter_env["current_uid"]
    resume_id = str(cover_letter_env["resume_fresher"].id)

    # 1. Create
    r_create = client.post(
        "/api/v1/cover-letters/generate",
        json={"resume_id": resume_id, "raw_jd_text": SAMPLE_JD},
    )
    assert r_create.status_code == 201
    cl_id = r_create.json()["id"]

    # 2. Edit & Save
    custom_opening = "Custom edited opening highlighting verified FastAPI and Redis work for Stripe."
    sections = r_create.json()["structured_sections"]
    sections["opening"] = custom_opening
    r_patch = client.patch(
        f"/api/v1/cover-letters/{cl_id}",
        json={"structured_sections": sections},
    )
    assert r_patch.status_code == 200
    assert r_patch.json()["has_user_edits"] is True
    assert custom_opening in r_patch.json()["effective_content"]

    # 3. Improve single paragraph without touching saved draft
    r_assist = client.post(
        f"/api/v1/cover-letters/{cl_id}/improve-paragraph",
        json={
            "section_key": "opening",
            "current_text": custom_opening,
            "instruction": "Make it even crisper",
        },
    )
    assert r_assist.status_code == 200
    assert r_assist.json()["section_key"] == "opening"
    assert len(r_assist.json()["improved_text"]) > 15

    # 4. Regenerate without confirm_overwrite_edits -> 409 Conflict
    r_regen_blocked = client.post(
        f"/api/v1/cover-letters/{cl_id}/regenerate",
        json={"confirm_overwrite_edits": False},
    )
    assert r_regen_blocked.status_code == 409

    # Confirm overwrite -> succeeds and increments generation_count
    r_regen_ok = client.post(
        f"/api/v1/cover-letters/{cl_id}/regenerate",
        json={"confirm_overwrite_edits": True},
    )
    assert r_regen_ok.status_code == 200
    assert r_regen_ok.json()["generation_count"] == 2
    assert r_regen_ok.json()["has_user_edits"] is False

    # Re-apply a recognizable edit to verify PDF reflects edited content!
    edited_marker = "Specifically tailored FastAPI and PostgreSQL architecture contribution for Stripe."
    secs2 = r_regen_ok.json()["structured_sections"]
    secs2["value_proposition"] = edited_marker
    assert client.patch(f"/api/v1/cover-letters/{cl_id}", json={"structured_sections": secs2}).status_code == 200

    # 5. Export A4 PDF & inspect selectable text
    r_pdf = client.get(f"/api/v1/cover-letters/{cl_id}/export/pdf")
    assert r_pdf.status_code == 200
    assert r_pdf.headers["content-type"].startswith("application/pdf")
    assert "Stripe_Backend_Engineer_Cover_Letter.pdf" in r_pdf.headers.get("content-disposition", "")
    assert r_pdf.content.startswith(b"%PDF-")

    pdf_reader = pypdf.PdfReader(io.BytesIO(r_pdf.content))
    assert len(pdf_reader.pages) == 1
    page = pdf_reader.pages[0]
    assert 590 <= float(page.mediabox.width) <= 600
    assert 835 <= float(page.mediabox.height) <= 845
    extracted = page.extract_text()
    assert "Jordan Patel" in extracted
    assert "Stripe" in extracted
    assert "Specifically tailored FastAPI" in extracted

    # 6. Cross-user isolation (USER_B cannot read, edit, regenerate, improve, export, or delete USER_A's cover letter)
    current_uid["id"] = cover_letter_env["user_b"]
    current_uid["email"] = "other@example.com"
    try:
        assert client.get("/api/v1/cover-letters").json()["total"] == 0
        assert client.get(f"/api/v1/cover-letters/{cl_id}").status_code == 404
        assert client.patch(f"/api/v1/cover-letters/{cl_id}", json={"job_title": "Hack"}).status_code == 404
        assert client.post(f"/api/v1/cover-letters/{cl_id}/regenerate", json={"confirm_overwrite_edits": True}).status_code == 404
        assert (
            client.post(
                f"/api/v1/cover-letters/{cl_id}/improve-paragraph",
                json={"section_key": "opening", "current_text": "Attempted hijacking paragraph text."},
            ).status_code
            == 404
        )
        assert client.get(f"/api/v1/cover-letters/{cl_id}/export/pdf").status_code == 404
        assert client.delete(f"/api/v1/cover-letters/{cl_id}").status_code == 404
    finally:
        current_uid["id"] = cover_letter_env["user_a"]
        current_uid["email"] = "jordan@example.com"

    # 7. Delete as owner -> 204, subsequent GET -> 404
    assert client.delete(f"/api/v1/cover-letters/{cl_id}").status_code == 204
    assert client.get(f"/api/v1/cover-letters/{cl_id}").status_code == 404


def test_full_text_sync_long_pdf_no_clipping_and_acronym_casing(cover_letter_env, monkeypatch):
    from src.resume_builder.ai.provider_manager import ProviderManager
    from src.resume_builder.cover_letter.generator import _lowercase_clause_start

    # Acronym casing check
    assert _lowercase_clause_start("AWS Lambda pipelines") == "AWS Lambda pipelines"
    assert _lowercase_clause_start("Built REST endpoints") == "built REST endpoints"

    monkeypatch.setattr(ProviderManager, "get_priority_chain", lambda self, req=None: [])
    client = cover_letter_env["client"]
    resume_id = str(cover_letter_env["resume_fresher"].id)

    r_gen = client.post(
        "/api/v1/cover-letters/generate",
        json={"resume_id": resume_id, "raw_jd_text": SAMPLE_JD},
    )
    assert r_gen.status_code == 201
    cl_id = r_gen.json()["id"]

    # Free-form full-text edit changing recipient/company + long body (>900 words) + &/< newlines
    long_detail = "Designed resilient Python & FastAPI services for distributed workloads. " * 90
    full_text_edit = (
        "Jordan Patel\n"
        "jordan@example.com | +1 555-0100\n\n"
        "December 3, 2026\n"
        "Elena Vance\n"
        "Vercel Platform\n\n"
        "Subject: Application for Staff Backend Role\n\n"
        "Dear Elena Vance,\n\n"
        "Opening line aligned with verified Python & PostgreSQL delivery.\nLine two preserved.\n\n"
        f"{long_detail.strip()}\n\n"
        "Final value statement highlighting ownership.\n\n"
        "Closing gratitude for reviewing my application.\n\n"
        "Best regards,\n"
        "Jordan Patel"
    )
    r_patch = client.patch(f"/api/v1/cover-letters/{cl_id}", json={"edited_content": full_text_edit})
    assert r_patch.status_code == 200
    sections = r_patch.json()["structured_sections"]
    assert sections["recipient_name"] == "Elena Vance"
    assert sections["company_name"] == "Vercel Platform"
    assert sections["opening"].startswith("Opening line aligned")
    assert "Elena Vance" not in sections["opening"]

    # Export long PDF and confirm multi-page flow without clipping final signature
    r_pdf = client.get(f"/api/v1/cover-letters/{cl_id}/export/pdf")
    assert r_pdf.status_code == 200
    reader = pypdf.PdfReader(io.BytesIO(r_pdf.content))
    assert len(reader.pages) >= 2
    all_text = "\n".join(page.extract_text() for page in reader.pages)
    assert "Elena Vance" in all_text
    assert "Best regards," in all_text
    assert "Closing gratitude" in all_text

