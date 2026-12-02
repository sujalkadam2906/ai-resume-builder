"""GitHub repository intelligence, transparent relevance scoring, and non-fabricating AI analysis."""

from .relevance import (
    compute_repository_relevance,
    analyze_repository_content,
    sanitize_readme_excerpt,
    detect_duplicate_against_projects,
)

__all__ = [
    "compute_repository_relevance",
    "analyze_repository_content",
    "sanitize_readme_excerpt",
    "detect_duplicate_against_projects",
]
