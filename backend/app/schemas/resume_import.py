"""Pydantic schemas for PDF/DOCX Existing Resume Import and Review Workflow."""

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
import uuid
from pydantic import BaseModel, ConfigDict, Field


class ResumeImportResponse(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    target_profile_id: Optional[uuid.UUID] = None
    source_filename: str
    file_type: str
    file_size_bytes: int
    status: str
    extracted_data: Dict[str, Any] = Field(default_factory=dict)
    conflicts: List[Dict[str, Any]] = Field(default_factory=list)
    extraction_warnings: List[str] = Field(default_factory=list)
    injection_flags: List[str] = Field(default_factory=list)
    confirmed_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ResumeImportConfirmRequest(BaseModel):
    mode: Literal["merge", "replace", "create_new"] = Field(
        "merge",
        description="merge: add new entries & apply approved field resolutions; replace: replace approved sections; create_new: create a new CandidateProfile.",
    )
    target_profile_id: Optional[str] = Field(
        None,
        description="Target profile UUID or slug when mode is 'merge' or 'replace'.",
    )
    new_profile_name: Optional[str] = Field(
        None,
        max_length=255,
        description="Optional display/full name when creating a new profile.",
    )
    reviewed_data: Dict[str, Any] = Field(
        ...,
        description="User-reviewed and corrected extraction sections ready for persistence.",
    )
    conflict_resolutions: Dict[str, Literal["keep_existing", "use_imported", "keep_both"]] = Field(
        default_factory=dict,
        description="Explicit per-conflict resolution choices.",
    )
    selected_sections: List[str] = Field(
        default_factory=lambda: [
            "personal_info",
            "skills",
            "educations",
            "experiences",
            "projects",
            "certifications",
            "achievements",
            "professional_developments",
        ],
        description="Sections the user chose to import.",
    )
