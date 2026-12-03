"""AI Cover Letter generation, verification, and section management package."""

from .generator import (
    CoverLetterFactContext,
    build_fact_context_from_resume,
    format_cover_letter_text,
    generate_cover_letter_draft,
    refine_cover_letter_paragraph,
    sync_sections_with_text,
)

__all__ = [
    "CoverLetterFactContext",
    "build_fact_context_from_resume",
    "format_cover_letter_text",
    "generate_cover_letter_draft",
    "refine_cover_letter_paragraph",
    "sync_sections_with_text",
]
