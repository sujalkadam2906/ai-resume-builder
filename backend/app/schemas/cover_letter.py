"""Pydantic request and response schemas for AI Cover Letter generation, editing, and PDF export."""

from datetime import datetime
from typing import Dict, List, Literal, Optional
import uuid
from pydantic import BaseModel, ConfigDict, Field, field_validator


class CoverLetterHeaderSchema(BaseModel):
    full_name: str = ""
    email: str = ""
    phone: str = ""
    location: str = ""
    linkedin: str = ""
    github: str = ""
    portfolio: str = ""


class CoverLetterSectionsSchema(BaseModel):
    header: CoverLetterHeaderSchema = Field(default_factory=CoverLetterHeaderSchema)
    date_str: str = ""
    recipient_name: str = "Hiring Manager"
    company_name: str = ""
    subject: str = ""
    salutation: str = "Dear Hiring Manager,"
    opening: str = ""
    body_paragraphs: List[str] = Field(default_factory=list)
    value_proposition: str = ""
    closing: str = ""
    sign_off: str = "Sincerely,"
    signature_name: str = ""
    tone: Literal["fresher", "experienced"] = "experienced"


class CoverLetterMatchedHighlights(BaseModel):
    matched_skills: List[str] = Field(default_factory=list)
    highlighted_projects: List[str] = Field(default_factory=list)
    missing_skills: List[str] = Field(default_factory=list)
    experience_level: str = "experienced"


class CoverLetterGenerateRequest(BaseModel):
    resume_id: uuid.UUID = Field(..., description="Owned tailored resume UUID to ground the cover letter in")
    raw_jd_text: str = Field(
        ...,
        min_length=30,
        max_length=50000,
        description="Target job description text (minimum 30 meaningful characters)",
    )
    company_name: Optional[str] = Field(None, max_length=255, description="Optional hiring company name override")
    job_title: Optional[str] = Field(None, max_length=255, description="Optional target job title override")
    recipient_name: Optional[str] = Field(None, max_length=255, description="Optional hiring manager / recipient name")
    ai_provider: Optional[str] = Field(None, max_length=64, description="Optional requested AI provider key")

    @field_validator("raw_jd_text")
    @classmethod
    def validate_meaningful_jd(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 30 or len(cleaned.split()) < 5:
            raise ValueError(
                "Please paste a complete job description (at least 30 characters and 5 words) so the cover letter can be tailored accurately."
            )
        return cleaned


class CoverLetterRegenerateRequest(BaseModel):
    company_name: Optional[str] = Field(None, max_length=255)
    job_title: Optional[str] = Field(None, max_length=255)
    recipient_name: Optional[str] = Field(None, max_length=255)
    raw_jd_text: Optional[str] = Field(None, min_length=30, max_length=50000)
    ai_provider: Optional[str] = Field(None, max_length=64)
    confirm_overwrite_edits: bool = Field(
        default=False,
        description="Must be True to replace user-edited content if custom edits already exist.",
    )

    @field_validator("raw_jd_text")
    @classmethod
    def validate_optional_jd(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip()
        if len(cleaned) < 30 or len(cleaned.split()) < 5:
            raise ValueError("Job description must contain at least 30 characters and 5 words.")
        return cleaned


class CoverLetterUpdateRequest(BaseModel):
    job_title: Optional[str] = Field(None, min_length=1, max_length=255)
    company_name: Optional[str] = Field(None, min_length=1, max_length=255)
    recipient_name: Optional[str] = Field(None, min_length=1, max_length=255)
    edited_content: Optional[str] = Field(None, min_length=20, max_length=25000)
    structured_sections: Optional[CoverLetterSectionsSchema] = None


class CoverLetterParagraphAssistRequest(BaseModel):
    section_key: Literal["opening", "body_0", "body_1", "body_2", "value_proposition", "closing"] = Field(
        ..., description="Target paragraph section to refine"
    )
    current_text: str = Field(..., min_length=10, max_length=5000)
    instruction: str = Field(
        default="Sharpen clarity, keep all facts verified, and align concisely with the target role.",
        min_length=3,
        max_length=500,
    )
    ai_provider: Optional[str] = Field(None, max_length=64)


class CoverLetterParagraphAssistResponse(BaseModel):
    section_key: str
    improved_text: str
    model_used: str
    warnings: List[str] = Field(default_factory=list)


class CoverLetterResponse(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    resume_id: uuid.UUID
    profile_id: Optional[uuid.UUID] = None
    resume_title: Optional[str] = None
    job_title: str
    company_name: str
    recipient_name: str
    raw_jd_text: str
    generated_content: str
    edited_content: Optional[str] = None
    effective_content: str
    structured_sections: CoverLetterSectionsSchema
    matched_highlights: CoverLetterMatchedHighlights
    model_used: str
    generation_count: int
    has_user_edits: bool
    warnings: List[str] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class CoverLetterPaginationResponse(BaseModel):
    items: List[CoverLetterResponse]
    total: int
    page: int
    size: int
    pages: int
