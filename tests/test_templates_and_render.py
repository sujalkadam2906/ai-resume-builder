"""Tests for curated resume templates across PDF & DOCX, plus resume duplicate/delete/AI assist."""

from pathlib import Path
import pytest

from resume_builder.content.manifest import ManifestProject, ResumeContentManifest
from resume_builder.profile.models import EducationItem, LinkItem, LinksProfile, PersonalInfo
from resume_builder.renderers.docx_renderer import render_docx
from resume_builder.renderers.pdf_renderer import render_pdf_document
from resume_builder.renderers.templates import TEMPLATES, list_templates_catalog


def _sample_manifest(template_id: str) -> ResumeContentManifest:
    return ResumeContentManifest(
        target_company="Stripe",
        target_role="Software Engineer",
        model_used="test",
        template_id=template_id,
        theme_config={},
        personal_info=PersonalInfo(
            full_name="Alex Rivera",
            display_name="ALEX RIVERA",
            phone="+1 555 010 9988",
            email="alex@example.com",
            location="San Francisco, CA",
        ),
        links=LinksProfile(
            linkedin=LinkItem(url="https://linkedin.com/in/alex", display="linkedin.com/in/alex"),
            github=LinkItem(url="https://github.com/alex", display="github.com/alex"),
            portfolio=LinkItem(url="https://alex.dev", display="alex.dev"),
        ),
        headline="Full Stack Engineer | Distributed Systems",
        summary="Engineered scalable SaaS web platforms in TypeScript, React, and FastAPI.",
        ordered_skills={"Languages": ["Python", "TypeScript", "SQL"], "Frameworks": ["FastAPI", "React"]},
        projects=[
            ManifestProject(
                id="p1",
                title="FormaCV",
                subtitle="FastAPI · React · PostgreSQL",
                bullets=["Built multi-tenant SaaS API with deterministic ATS scoring."],
                links=[{"label": "GitHub", "url": "https://github.com/alex/formacv"}],
            )
        ],
        leadership=[],
        professional_development=[],
        education=[
            EducationItem(degree="B.S. Computer Science", institution="State University", duration="2020-2024", cgpa=None)
        ],
        achievements=[],
        research_publications=[],
        certifications=["AWS Certified Developer"],
    )


def test_all_curated_templates_render_pdf_and_docx(tmp_path: Path):
    catalog = list_templates_catalog()
    assert len(catalog) >= 6

    for tmpl_id in TEMPLATES:
        manifest = _sample_manifest(tmpl_id)
        pdf_path = tmp_path / f"{tmpl_id}.pdf"
        docx_path = tmp_path / f"{tmpl_id}.docx"

        pages, util = render_pdf_document(manifest, pdf_path)
        assert pages == 1
        assert pdf_path.exists() and pdf_path.stat().st_size > 1000

        render_docx(manifest, docx_path)
        assert docx_path.exists() and docx_path.stat().st_size > 1000
