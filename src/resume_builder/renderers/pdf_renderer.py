"""Multi-Template ReportLab PDF Renderer supporting Curated Themes, A4 Layout, and Visual QA."""

from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
import pypdf
import pypdfium2 as pdfium
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.platypus import SimpleDocTemplate

from ..content.compression_engine import OnePageCompressionEngine
from ..content.manifest import ResumeContentManifest
from .components import (
    ComponentStyles,
    build_certifications,
    build_education,
    build_leadership_and_achievements,
    build_professional_development,
    build_professional_summary,
    build_project_entry,
    build_resume_header,
    build_section_heading,
    build_technical_skills,
)
from .design_system import (
    MARGIN_BOTTOM_PT,
    MARGIN_LEFT_PT,
    MARGIN_RIGHT_PT,
    MARGIN_TOP_PT,
    PAGE_BORDER_INSET_PT,
    PAGE_BORDER_WIDTH_PT,
    PAGE_HEIGHT_PT,
    PAGE_WIDTH_PT,
    USABLE_HEIGHT_PT,
    USABLE_WIDTH_PT,
)
from .templates import ResumeTemplateSpec, resolve_template_spec


class RenderResult(dict):
    """Dual-compatibility return type behaving as int and dict with attributes."""

    @property
    def page_count(self) -> int:
        return self["page_count"]

    @property
    def vertical_utilization_pct(self) -> float:
        return self["vertical_utilization_pct"]

    @property
    def preview_png(self) -> str:
        return self["preview_png"]

    def __int__(self) -> int:
        return self["page_count"]

    def __eq__(self, other: Any) -> bool:
        if isinstance(other, int):
            return self["page_count"] == other
        return super().__eq__(other)

    def __str__(self) -> str:
        return str(self["page_count"])


def make_page_decorator(spec: ResumeTemplateSpec):
    """Build a ReportLab canvas callback respecting template show_page_border & primary color."""
    border_color = colors.HexColor(spec.primary_hex)

    def _draw(canvas, doc) -> None:
        if not spec.show_page_border:
            return
        canvas.saveState()
        canvas.setStrokeColor(border_color)
        canvas.setLineWidth(PAGE_BORDER_WIDTH_PT)
        canvas.rect(
            PAGE_BORDER_INSET_PT,
            PAGE_BORDER_INSET_PT,
            PAGE_WIDTH_PT - (2 * PAGE_BORDER_INSET_PT),
            PAGE_HEIGHT_PT - (2 * PAGE_BORDER_INSET_PT),
            stroke=1,
            fill=0,
        )
        canvas.restoreState()

    return _draw


def assemble_story(
    manifest: ResumeContentManifest,
    styles: ComponentStyles,
) -> List[Any]:
    """Assemble resume sections according to custom section_order or template default sequence."""
    story: List[Any] = []
    story.extend(build_resume_header(manifest, styles))

    default_order = styles.spec.default_section_order or [
        "summary",
        "skills",
        "projects",
        "professional_development",
        "education",
        "experience",
        "certifications",
    ]
    order = manifest.section_order if manifest.section_order else default_order
    hidden = set((manifest.theme_config or {}).get("hidden_sections") or [])

    seen = set()
    ordered_keys = []
    for k in list(order) + default_order:
        if k not in seen and k not in hidden:
            seen.add(k)
            ordered_keys.append(k)

    for sec_key in ordered_keys:
        if sec_key == "summary":
            story.extend(build_professional_summary(manifest.summary, styles))
        elif sec_key == "skills":
            story.extend(build_technical_skills(manifest.ordered_skills, styles))
        elif sec_key == "projects" and manifest.projects:
            story.extend(build_section_heading("PROJECTS", styles))
            for proj in manifest.projects:
                story.extend(build_project_entry(proj, styles))
        elif sec_key == "professional_development" and manifest.professional_development:
            story.extend(build_professional_development(manifest.professional_development, styles))
        elif sec_key == "education" and manifest.education:
            story.extend(build_education(manifest.education, styles))
        elif sec_key == "experience":
            story.extend(build_leadership_and_achievements(manifest.leadership, manifest.achievements, styles))
        elif sec_key == "certifications" and manifest.certifications:
            story.extend(build_certifications(manifest.certifications, styles))

    return story


def measure_content_height(story: List[Any]) -> float:
    total_height = 0.0
    for flowable in story:
        _, h = flowable.wrap(USABLE_WIDTH_PT, USABLE_HEIGHT_PT)
        total_height += h
    return total_height


def render_pdf_document(
    manifest: ResumeContentManifest,
    output_path: Path,
    compression_level: int = 0,
    spacing_boost: float = 0.0,
    prohibited_terms: Optional[List[str]] = None,
) -> Tuple[int, float]:
    """Builds PDF document using ReportLab respecting selected template_id & theme_config."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    spec = resolve_template_spec(
        getattr(manifest, "template_id", "modern_professional"),
        getattr(manifest, "theme_config", None),
    )
    styles = ComponentStyles(spec=spec)

    if spacing_boost > 0:
        styles.section_heading_style.spaceBefore += spacing_boost

    story = assemble_story(manifest, styles)
    content_height = measure_content_height(story)
    utilization_pct = (content_height / USABLE_HEIGHT_PT) * 100.0

    doc = SimpleDocTemplate(
        str(output_path),
        pagesize=(PAGE_WIDTH_PT, PAGE_HEIGHT_PT),
        leftMargin=MARGIN_LEFT_PT,
        rightMargin=MARGIN_RIGHT_PT,
        topMargin=MARGIN_TOP_PT,
        bottomMargin=MARGIN_BOTTOM_PT,
    )

    decorator = make_page_decorator(spec)
    doc.build(story, onFirstPage=decorator, onLaterPages=decorator)

    reader = pypdf.PdfReader(str(output_path))
    actual_pages = len(reader.pages)
    if prohibited_terms:
        extracted_text = "\n".join(p.extract_text() or "" for p in reader.pages).lower()
        for term in prohibited_terms:
            t_clean = (term or "").strip().lower()
            if t_clean and t_clean in extracted_text:
                raise ValueError(f"Critical Violation: '{term}' found in rendered PDF document text!")

    return actual_pages, round(utilization_pct, 1)


def generate_preview_png(pdf_path: Path, png_path: Optional[Path] = None, scale: float = 2.0) -> Path:
    if png_path is None:
        png_path = pdf_path.with_name(f"{pdf_path.stem}_Preview.png")
    doc = pdfium.PdfDocument(str(pdf_path))
    page = doc[0]
    image = page.render(scale=scale).to_pil()
    image.save(str(png_path))
    return png_path


def render_pdf_guaranteed_one_page(
    manifest: ResumeContentManifest,
    output_path: Path,
    target_min_utilization: float = 88.0,
    target_max_utilization: float = 94.0,
    prohibited_terms: Optional[List[str]] = None,
) -> RenderResult:
    pages, util = render_pdf_document(
        manifest, output_path, compression_level=0, spacing_boost=0.0, prohibited_terms=prohibited_terms
    )

    if pages == 1 and target_min_utilization <= util <= target_max_utilization:
        preview_png = generate_preview_png(output_path)
        return RenderResult({
            "page_count": 1,
            "vertical_utilization_pct": util,
            "preview_png": str(preview_png),
            "compression_level": 0,
        })

    if pages == 1 and util < target_min_utilization:
        for boost in [0.5, 1.0, 1.5]:
            p, u = render_pdf_document(
                manifest, output_path, compression_level=0, spacing_boost=boost, prohibited_terms=prohibited_terms
            )
            if p == 1:
                pages, util = p, u
                if util >= target_min_utilization:
                    break

    if pages > 1:
        for level in [1, 2, 3]:
            compressed_manifest = OnePageCompressionEngine.compress(manifest, level=level)
            p, u = render_pdf_document(
                compressed_manifest, output_path, compression_level=level, prohibited_terms=prohibited_terms
            )
            if p == 1:
                pages, util = p, u
                break

    preview_png = generate_preview_png(output_path)
    return RenderResult({
        "page_count": pages,
        "vertical_utilization_pct": util,
        "preview_png": str(preview_png),
    })


create_pdf = render_pdf_document
