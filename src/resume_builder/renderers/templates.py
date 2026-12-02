"""Curated Resume Theme & Template Registry shared across PDF, DOCX, and Browser Preview."""

from dataclasses import dataclass, field
import re
from typing import Any, Dict, List, Optional


@dataclass(frozen=True)
class ResumeTemplateSpec:
    id: str
    name: str
    category: str
    description: str
    ats_compatibility_note: str
    is_ats_recommended: bool
    primary_hex: str
    accent_hex: str
    secondary_text_hex: str
    body_text_hex: str
    heading_bg_hex: Optional[str]
    divider_hex: str
    hyperlink_hex: str
    font_family: str  # "serif" | "sans"
    heading_style: str  # "shaded_bar" | "underline" | "clean_rule" | "caps_accent"
    header_alignment: str  # "center" | "left"
    show_page_border: bool
    default_section_order: List[str] = field(default_factory=list)


TEMPLATES: Dict[str, ResumeTemplateSpec] = {
    "modern_professional": ResumeTemplateSpec(
        id="modern_professional",
        name="Modern Professional",
        category="Modern Professional",
        description="Clean single-column layout in deep slate & indigo accents with crisp hairline dividers and modern sans-serif typography.",
        ats_compatibility_note="High ATS compatibility: single-column text flow, zero decorative frames or multi-column tables.",
        is_ats_recommended=True,
        primary_hex="#0F172A",
        accent_hex="#4338CA",
        secondary_text_hex="#475569",
        body_text_hex="#1E293B",
        heading_bg_hex=None,
        divider_hex="#CBD5E1",
        hyperlink_hex="#2563EB",
        font_family="sans",
        heading_style="clean_rule",
        header_alignment="left",
        show_page_border=False,
        default_section_order=["summary", "skills", "projects", "experience", "professional_development", "education", "certifications"],
    ),
    "minimal_ats": ResumeTemplateSpec(
        id="minimal_ats",
        name="Minimal ATS",
        category="Minimal ATS",
        description="Strict black-and-white classic typography engineered specifically for legacy and modern Applicant Tracking Systems.",
        ats_compatibility_note="Maximum ATS compatibility: pure grayscale, standard Times typography, zero fills, borders, or decorative graphics.",
        is_ats_recommended=True,
        primary_hex="#111827",
        accent_hex="#111827",
        secondary_text_hex="#374151",
        body_text_hex="#111827",
        heading_bg_hex=None,
        divider_hex="#9CA3AF",
        hyperlink_hex="#1D4ED8",
        font_family="serif",
        heading_style="underline",
        header_alignment="center",
        show_page_border=False,
        default_section_order=["summary", "skills", "experience", "projects", "education", "professional_development", "certifications"],
    ),
    "executive": ResumeTemplateSpec(
        id="executive",
        name="Executive Editorial",
        category="Executive",
        description="Authoritative editorial serif layout pairing deep charcoal typography with restrained warm bronze horizontal rules.",
        ats_compatibility_note="High ATS compatibility: clean single-column structure; decorative accent lines are vector rules ignored safely by parsers.",
        is_ats_recommended=True,
        primary_hex="#1E293B",
        accent_hex="#9A7B4F",
        secondary_text_hex="#475569",
        body_text_hex="#1E293B",
        heading_bg_hex="#F8FAFC",
        divider_hex="#CBD5E1",
        hyperlink_hex="#2563EB",
        font_family="serif",
        heading_style="caps_accent",
        header_alignment="center",
        show_page_border=False,
        default_section_order=["summary", "experience", "projects", "skills", "education", "professional_development", "certifications"],
    ),
    "technical_engineer": ResumeTemplateSpec(
        id="technical_engineer",
        name="Technical / Software Engineer",
        category="Technical / Software Engineer",
        description="Developer-focused compact hierarchy elevating Skills & Systems Projects with cobalt blue accents.",
        ats_compatibility_note="High ATS compatibility: linear section hierarchy prioritizing technical stack readability.",
        is_ats_recommended=True,
        primary_hex="#0F172A",
        accent_hex="#2563EB",
        secondary_text_hex="#475569",
        body_text_hex="#1F2937",
        heading_bg_hex="#EFF6FF",
        divider_hex="#BFDBFE",
        hyperlink_hex="#2563EB",
        font_family="sans",
        heading_style="shaded_bar",
        header_alignment="left",
        show_page_border=False,
        default_section_order=["summary", "skills", "projects", "experience", "education", "professional_development", "certifications"],
    ),
    "classic_corporate": ResumeTemplateSpec(
        id="classic_corporate",
        name="Classic Framed Corporate",
        category="Classic Corporate",
        description="Formal bordered layout in Deep Teal & Warm Copper with subtle pale-mint section banners.",
        ats_compatibility_note="Good ATS compatibility: text stays strictly single-column; optional outer frame border is safe in modern parsers though Minimal ATS avoids borders altogether.",
        is_ats_recommended=True,
        primary_hex="#174A45",
        accent_hex="#C47A42",
        secondary_text_hex="#475B55",
        body_text_hex="#263238",
        heading_bg_hex="#E9F0ED",
        divider_hex="#D4DFD9",
        hyperlink_hex="#267BF1",
        font_family="serif",
        heading_style="shaded_bar",
        header_alignment="center",
        show_page_border=True,
        default_section_order=["summary", "skills", "projects", "professional_development", "education", "experience", "certifications"],
    ),
    "academic_graduate": ResumeTemplateSpec(
        id="academic_graduate",
        name="Academic & Graduate",
        category="Graduate / Fresher",
        description="Education-forward layout highlighting academic credentials, research publications, and technical projects first.",
        ats_compatibility_note="High ATS compatibility: standard single-column academic sequence ideal for fresh graduates and research roles.",
        is_ats_recommended=True,
        primary_hex="#1E1B4B",
        accent_hex="#4F46E5",
        secondary_text_hex="#4B5563",
        body_text_hex="#1F2937",
        heading_bg_hex=None,
        divider_hex="#E5E7EB",
        hyperlink_hex="#2563EB",
        font_family="serif",
        heading_style="clean_rule",
        header_alignment="center",
        show_page_border=False,
        default_section_order=["summary", "education", "skills", "projects", "experience", "professional_development", "certifications"],
    ),
}

_HEX_RE = re.compile(r"^#[0-9A-Fa-f]{6}$")


def resolve_template_spec(
    template_id: Optional[str] = None,
    theme_config: Optional[Dict[str, Any]] = None,
) -> ResumeTemplateSpec:
    """Resolve a template specification with optional user color/typography/border customizations."""
    base = TEMPLATES.get((template_id or "modern_professional").strip(), TEMPLATES["modern_professional"])
    cfg = theme_config or {}

    accent_hex = cfg.get("accent_color") if isinstance(cfg.get("accent_color"), str) and _HEX_RE.match(cfg.get("accent_color")) else base.accent_hex
    primary_hex = cfg.get("primary_color") if isinstance(cfg.get("primary_color"), str) and _HEX_RE.match(cfg.get("primary_color")) else base.primary_hex
    font_family = cfg.get("font_family") if cfg.get("font_family") in ("serif", "sans") else base.font_family
    show_page_border = bool(cfg["show_page_border"]) if "show_page_border" in cfg else base.show_page_border
    header_alignment = cfg.get("header_alignment") if cfg.get("header_alignment") in ("center", "left") else base.header_alignment

    return ResumeTemplateSpec(
        id=base.id,
        name=base.name,
        category=base.category,
        description=base.description,
        ats_compatibility_note=base.ats_compatibility_note,
        is_ats_recommended=base.is_ats_recommended,
        primary_hex=primary_hex,
        accent_hex=accent_hex,
        secondary_text_hex=base.secondary_text_hex,
        body_text_hex=base.body_text_hex,
        heading_bg_hex=base.heading_bg_hex,
        divider_hex=base.divider_hex,
        hyperlink_hex=base.hyperlink_hex,
        font_family=font_family,
        heading_style=base.heading_style,
        header_alignment=header_alignment,
        show_page_border=show_page_border,
        default_section_order=list(base.default_section_order),
    )


def list_templates_catalog() -> List[Dict[str, Any]]:
    """Serialize all curated templates for frontend selection UI."""
    return [
        {
            "id": t.id,
            "name": t.name,
            "category": t.category,
            "description": t.description,
            "ats_compatibility_note": t.ats_compatibility_note,
            "is_ats_recommended": t.is_ats_recommended,
            "primary_hex": t.primary_hex,
            "accent_hex": t.accent_hex,
            "heading_bg_hex": t.heading_bg_hex,
            "divider_hex": t.divider_hex,
            "font_family": t.font_family,
            "heading_style": t.heading_style,
            "header_alignment": t.header_alignment,
            "show_page_border": t.show_page_border,
            "default_section_order": t.default_section_order,
        }
        for t in TEMPLATES.values()
    ]
