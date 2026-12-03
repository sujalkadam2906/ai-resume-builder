"""SQLAlchemy models export for AI Resume Builder Platform."""

from backend.app.database.base import Base, TimestampMixin, JSONVariant
from backend.app.models.candidate import (
    CandidateProfile,
    Education,
    Experience,
    Skill,
    Project,
    Certification,
    Achievement,
    ProfessionalDevelopment,
)
from backend.app.models.resume import (
    JobDescription,
    Resume,
    ResumeVersion,
    ATSEvaluation,
    FileAsset,
)
from backend.app.models.github import (
    GitHubConnection,
    GitHubRepository,
)
from backend.app.models.resume_import import (
    ResumeImport,
)
from backend.app.models.cover_letter import (
    CoverLetter,
)

__all__ = [
    "Base",
    "TimestampMixin",
    "JSONVariant",
    "CandidateProfile",
    "Education",
    "Experience",
    "Skill",
    "Project",
    "Certification",
    "Achievement",
    "ProfessionalDevelopment",
    "JobDescription",
    "Resume",
    "ResumeVersion",
    "ATSEvaluation",
    "FileAsset",
    "GitHubConnection",
    "GitHubRepository",
    "ResumeImport",
    "CoverLetter",
]
