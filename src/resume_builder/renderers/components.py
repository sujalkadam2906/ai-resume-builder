"""Modular Layout Components for ReportLab Document Rendering supporting Curated Resume Templates."""

from typing import Any, Dict, List, Optional
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.platypus import HRFlowable, Paragraph, Spacer, Table, TableStyle

from ..content.manifest import ManifestProject, ResumeContentManifest
from ..profile.models import AchievementItem, EducationItem, LeadershipItem, ProfessionalDevelopmentItem
from ..utils.text_cleaner import escape_xml, escape_xml_attr, normalize_url
from .design_system import (
    FONT_BODY,
    FONT_BULLET,
    FONT_CANDIDATE_NAME,
    FONT_CONTACT,
    FONT_PROJECT_TECH,
    FONT_PROJECT_TITLE,
    FONT_SECTION_HEADING,
    FONT_SERIF_BOLD,
    FONT_SERIF_REGULAR,
    FONT_TARGET_TITLE,
    LEADING_BODY,
    LEADING_BULLET,
    LEADING_CANDIDATE_NAME,
    LEADING_CONTACT,
    LEADING_PROJECT_TECH,
    LEADING_PROJECT_TITLE,
    LEADING_SECTION_HEADING,
    LEADING_TARGET_TITLE,
    SECTION_DIVIDER_WIDTH_PT,
    USABLE_WIDTH_PT,
)
from .templates import ResumeTemplateSpec, resolve_template_spec


class ComponentStyles:
    """Dynamic styles repository honoring the selected ResumeTemplateSpec."""

    def __init__(self, spec: Optional[ResumeTemplateSpec] = None):
        styles = getSampleStyleSheet()
        self.spec = spec or resolve_template_spec("classic_corporate")

        is_sans = self.spec.font_family == "sans"
        font_reg = "Helvetica" if is_sans else FONT_SERIF_REGULAR
        font_bold = "Helvetica-Bold" if is_sans else FONT_SERIF_BOLD
        self.font_reg = font_reg
        self.font_bold = font_bold

        self.color_primary = colors.HexColor(self.spec.primary_hex)
        self.color_accent = colors.HexColor(self.spec.accent_hex)
        self.color_secondary = colors.HexColor(self.spec.secondary_text_hex)
        self.color_body = colors.HexColor(self.spec.body_text_hex)
        self.color_divider = colors.HexColor(self.spec.divider_hex)
        self.color_heading_bg = colors.HexColor(self.spec.heading_bg_hex) if self.spec.heading_bg_hex else None
        self.hex_primary = self.spec.primary_hex
        self.hex_accent = self.spec.accent_hex
        self.hex_secondary = self.spec.secondary_text_hex
        self.hex_hyperlink = self.spec.hyperlink_hex

        align_header = 0 if self.spec.header_alignment == "left" else 1

        self.name_style = ParagraphStyle(
            "HeaderName",
            parent=styles["Normal"],
            fontName=font_bold,
            fontSize=FONT_CANDIDATE_NAME,
            leading=LEADING_CANDIDATE_NAME,
            textColor=self.color_primary,
            alignment=align_header,
            spaceAfter=1.5,
        )

        self.headline_style = ParagraphStyle(
            "HeaderHeadline",
            parent=styles["Normal"],
            fontName=font_bold,
            fontSize=FONT_TARGET_TITLE,
            leading=LEADING_TARGET_TITLE,
            textColor=self.color_accent,
            alignment=align_header,
            spaceAfter=2.0,
        )

        self.contact_style = ParagraphStyle(
            "HeaderContact",
            parent=styles["Normal"],
            fontName=font_reg,
            fontSize=FONT_CONTACT,
            leading=LEADING_CONTACT,
            textColor=self.color_secondary,
            alignment=align_header,
            spaceAfter=1.5,
        )

        self.links_style = ParagraphStyle(
            "HeaderLinks",
            parent=styles["Normal"],
            fontName=font_reg,
            fontSize=FONT_CONTACT,
            leading=LEADING_CONTACT,
            textColor=self.color_secondary,
            alignment=align_header,
            spaceAfter=3.0,
        )

        self.section_heading_style = ParagraphStyle(
            "SectionHeading",
            parent=styles["Normal"],
            fontName=font_bold,
            fontSize=FONT_SECTION_HEADING,
            leading=LEADING_SECTION_HEADING,
            textColor=self.color_primary,
            spaceBefore=0.0,
            spaceAfter=0.0,
        )

        self.body_style = ParagraphStyle(
            "Body",
            parent=styles["Normal"],
            fontName=font_reg,
            fontSize=FONT_BODY,
            leading=LEADING_BODY,
            textColor=self.color_body,
            alignment=0,
            spaceAfter=0.5,
        )

        self.project_title_style = ParagraphStyle(
            "ProjectTitle",
            parent=styles["Normal"],
            fontName=font_bold,
            fontSize=FONT_PROJECT_TITLE,
            leading=LEADING_PROJECT_TITLE,
            textColor=self.color_primary,
            spaceBefore=1.5,
            spaceAfter=0.0,
        )

        self.project_tech_style = ParagraphStyle(
            "ProjectTech",
            parent=styles["Normal"],
            fontName=font_reg,
            fontSize=FONT_PROJECT_TECH,
            leading=LEADING_PROJECT_TECH,
            textColor=self.color_secondary,
            spaceAfter=0.5,
        )

        self.bullet_style = ParagraphStyle(
            "Bullet",
            parent=styles["Normal"],
            fontName=font_reg,
            fontSize=FONT_BULLET,
            leading=LEADING_BULLET,
            textColor=self.color_body,
            leftIndent=11,
            firstLineIndent=-8,
            spaceAfter=0.5,
        )


def build_resume_header(manifest: ResumeContentManifest, styles: ComponentStyles) -> List[Any]:
    """Renders candidate header respecting template alignment, fonts, and hyperlinks."""
    flowables = []
    p_info = manifest.personal_info
    links = manifest.links

    flowables.append(Paragraph(escape_xml(p_info.display_name or p_info.full_name), styles.name_style))
    if manifest.headline:
        flowables.append(Paragraph(escape_xml(manifest.headline), styles.headline_style))

    contact_parts = []
    if p_info.phone:
        contact_parts.append(escape_xml(p_info.phone))
    if p_info.email:
        contact_parts.append(
            f'<a href="mailto:{escape_xml_attr(p_info.email)}" color="{styles.hex_hyperlink}"><u>{escape_xml(p_info.email)}</u></a>'
        )
    if p_info.location:
        contact_parts.append(escape_xml(p_info.location))

    if contact_parts:
        flowables.append(Paragraph("   |   ".join(contact_parts), styles.contact_style))

    def _get_link_field(item: Any, field: str, default: str = "") -> str:
        if isinstance(item, dict):
            return item.get(field, default) or default
        return getattr(item, field, default) or default

    li_item = getattr(links, "linkedin", None) if hasattr(links, "linkedin") else (links.get("linkedin") if isinstance(links, dict) else None)
    gh_item = getattr(links, "github", None) if hasattr(links, "github") else (links.get("github") if isinstance(links, dict) else None)
    pf_item = getattr(links, "portfolio", None) if hasattr(links, "portfolio") else (links.get("portfolio") if isinstance(links, dict) else None)

    links_parts = []
    for item, def_dom, def_lbl in (
        (li_item, "linkedin.com/in", ""),
        (gh_item, "github.com", ""),
        (pf_item, None, ""),
    ):
        raw_url = _get_link_field(item, "url", "")
        disp = _get_link_field(item, "display", def_lbl)
        if not raw_url and not disp:
            continue
        url = normalize_url(raw_url, default_domain=def_dom, fallback=disp)
        label_show = disp or raw_url
        if url:
            links_parts.append(f'<a href="{escape_xml_attr(url)}" color="{styles.hex_hyperlink}"><u>{escape_xml(label_show)}</u></a>')
        elif label_show:
            links_parts.append(f'<font color="{styles.hex_hyperlink}"><u>{escape_xml(label_show)}</u></font>')

    if links_parts:
        flowables.append(Paragraph("   |   ".join(links_parts), styles.links_style))

    flowables.append(HRFlowable(
        width="100%",
        thickness=0.8 if styles.spec.id in ("modern_professional", "executive") else 0.6,
        color=styles.color_accent if styles.spec.id == "executive" else styles.color_divider,
        spaceBefore=1,
        spaceAfter=3,
    ))
    return flowables


def build_section_heading(title: str, styles: ComponentStyles) -> List[Any]:
    """Builds a template-consistent section heading."""
    heading_p = Paragraph(title.upper(), styles.section_heading_style)
    h_style = styles.spec.heading_style

    if h_style == "shaded_bar":
        bg = styles.color_heading_bg or colors.HexColor("#F1F5F9")
        table = Table([[heading_p]], colWidths=[USABLE_WIDTH_PT])
        table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), bg),
            ("LINEBEFORE", (0, 0), (0, 0), 2.5, styles.color_accent),
            ("TOPPADDING", (0, 0), (-1, -1), 0.8),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 0.8),
            ("LEFTPADDING", (0, 0), (-1, -1), 4.0),
            ("RIGHTPADDING", (0, 0), (-1, -1), 4.0),
        ]))
        return [
            table,
            HRFlowable(
                width="100%",
                thickness=SECTION_DIVIDER_WIDTH_PT,
                color=styles.color_accent,
                spaceBefore=0.2,
                spaceAfter=0.8,
            ),
        ]

    if h_style == "caps_accent":
        bg = styles.color_heading_bg or colors.HexColor("#F8FAFC")
        table = Table([[heading_p]], colWidths=[USABLE_WIDTH_PT])
        table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), bg),
            ("TOPPADDING", (0, 0), (-1, -1), 1.5),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 1.5),
            ("LEFTPADDING", (0, 0), (-1, -1), 2.0),
            ("RIGHTPADDING", (0, 0), (-1, -1), 2.0),
        ]))
        return [
            Spacer(1, 3),
            table,
            HRFlowable(
                width="100%",
                thickness=1.0,
                color=styles.color_accent,
                spaceBefore=0.2,
                spaceAfter=2.0,
            ),
        ]

    return [
        Spacer(1, 1.5),
        heading_p,
        HRFlowable(
            width="100%",
            thickness=1.0 if h_style == "clean_rule" else 0.75,
            color=styles.color_accent if h_style == "clean_rule" else styles.color_primary,
            spaceBefore=0.5,
            spaceAfter=1.2,
        ),
    ]


def build_professional_summary(summary_text: str, styles: ComponentStyles) -> List[Any]:
    if not summary_text or not summary_text.strip():
        return []
    flowables = build_section_heading("PROFESSIONAL SUMMARY", styles)
    flowables.append(Paragraph(escape_xml(summary_text), styles.body_style))
    return flowables


def build_technical_skills(ordered_skills: Dict[str, List[str]], styles: ComponentStyles) -> List[Any]:
    non_empty = {k: v for k, v in (ordered_skills or {}).items() if v}
    if not non_empty:
        return []
    flowables = build_section_heading("TECHNICAL SKILLS", styles)
    skill_style = ParagraphStyle(
        "SkillItem",
        parent=styles.body_style,
        fontName=styles.font_reg,
        fontSize=9.0,
        leading=10.5,
        spaceAfter=0.5,
    )
    for cat_name, skill_items in non_empty.items():
        line_html = (
            f'<font color="{styles.hex_primary}"><b>{escape_xml(cat_name)}:</b></font> '
            f'{escape_xml(", ".join(skill_items))}'
        )
        flowables.append(Paragraph(line_html, skill_style))
    return flowables


def build_project_entry(project: ManifestProject, styles: ComponentStyles) -> List[Any]:
    flowables = []

    valid_links = []
    for l in (project.links or []):
        l_url = l.get("url") if isinstance(l, dict) else getattr(l, "url", "")
        l_label = l.get("label") if isinstance(l, dict) else getattr(l, "label", "")
        norm_proj_url = normalize_url(l_url)
        if norm_proj_url:
            clean_label = (l_label or "").strip("[] ").strip()
            low = clean_label.lower()
            if low in ("demo", "live", "live demo", "website", "app"):
                clean_label = "Live Demo"
            elif low in ("github", "code", "repo", "repository"):
                clean_label = "GitHub"
            elif not clean_label:
                clean_label = "Link"
            valid_links.append((clean_label, norm_proj_url))

    links_parts = [
        f'<a href="{escape_xml_attr(url)}" color="{styles.hex_hyperlink}"><u>{escape_xml(lbl)}</u></a>'
        for lbl, url in valid_links
    ]
    links_str = " | ".join(links_parts)

    title_html = f'<font color="{styles.hex_primary}"><b>{escape_xml(project.title)}</b></font>'
    if links_str:
        title_html += f"   {links_str}"
    flowables.append(Paragraph(title_html, styles.project_title_style))

    if project.subtitle:
        tech_cleaned = project.subtitle.replace(",", " · ")
        flowables.append(Paragraph(escape_xml(tech_cleaned), styles.project_tech_style))

    for b in (project.bullets or [])[:3]:
        flowables.append(Paragraph(f"•   {escape_xml(b)}", styles.bullet_style))

    return flowables


def build_professional_development(
    development: List[ProfessionalDevelopmentItem],
    styles: ComponentStyles,
) -> List[Any]:
    if not development:
        return []

    flowables = build_section_heading("PROFESSIONAL DEVELOPMENT & JOB SIMULATIONS", styles)
    for pd in development:
        date_part = f'   <font color="{styles.hex_secondary}">— {escape_xml(pd.date)}</font>' if getattr(pd, "date", None) else ""
        title_html = f'<font color="{styles.hex_primary}"><b>{escape_xml(pd.title)}</b></font>{date_part}'
        flowables.append(Paragraph(title_html, styles.project_title_style))
        for b in (pd.bullets or [])[:2]:
            flowables.append(Paragraph(f"•   {escape_xml(b)}", styles.bullet_style))

    return flowables


def build_education(education: List[EducationItem], styles: ComponentStyles) -> List[Any]:
    if not education:
        return []
    flowables = build_section_heading("EDUCATION", styles)
    for edu in education:
        degree_clean = (edu.degree or "Degree").strip()
        parts = [f'<font color="{styles.hex_primary}"><b>{escape_xml(degree_clean)}</b></font>']
        if edu.institution:
            inst_str = escape_xml(edu.institution)
            if edu.duration:
                inst_str += f'   <font color="{styles.hex_secondary}">({escape_xml(edu.duration)})</font>'
            parts.append(inst_str)
        elif edu.duration:
            parts.append(f'<font color="{styles.hex_secondary}">({escape_xml(edu.duration)})</font>')

        if edu.cgpa:
            cgpa_str = edu.cgpa if "/" in edu.cgpa else f"{edu.cgpa}/10"
            parts.append(f'<b>CGPA: {escape_xml(cgpa_str)}</b>')

        flowables.append(Paragraph("   |   ".join(parts), styles.body_style))
    return flowables


def build_leadership_and_achievements(
    leadership: List[LeadershipItem],
    achievements: List[AchievementItem],
    styles: ComponentStyles,
) -> List[Any]:
    if not leadership and not achievements:
        return []
    flowables = build_section_heading("LEADERSHIP & ACHIEVEMENTS", styles)

    for lead in (leadership or []):
        desc = getattr(lead, "description", "") or ""
        bullets_list = getattr(lead, "bullets", None) or []
        summary_line = desc or (bullets_list[0] if bullets_list else "")
        dur = f" ({escape_xml(lead.duration)})" if getattr(lead, "duration", None) else ""
        lead_html = (
            f'•   <font color="{styles.hex_primary}"><b>{escape_xml(lead.role)}</b></font> '
            f'— {escape_xml(lead.organization)}{dur}'
            + (f": {escape_xml(summary_line)}" if summary_line else "")
        )
        flowables.append(Paragraph(lead_html, styles.bullet_style))

    target_phrase = "EPJ Web of Conferences (2026)"
    doi_url = "https://doi.org/10.1051/epjconf/202635501004"
    for ach in (achievements or []):
        desc = escape_xml(ach.description or "")
        if target_phrase in desc:
            desc = desc.replace(
                target_phrase,
                f'<a href="{escape_xml_attr(doi_url)}" color="{styles.hex_hyperlink}"><u>{escape_xml(target_phrase)}</u></a>',
            )
        ach_html = (
            f'•   <font color="{styles.hex_primary}"><b>{escape_xml(ach.title)}</b></font>'
            + (f": {desc}" if desc else "")
        )
        flowables.append(Paragraph(ach_html, styles.bullet_style))

    return flowables


def build_certifications(certifications: List[str], styles: ComponentStyles) -> List[Any]:
    if not certifications:
        return []
    flowables = build_section_heading("CERTIFICATIONS", styles)
    certs_text = "   ·   ".join(escape_xml(c) for c in certifications if c)
    flowables.append(Paragraph(certs_text, styles.body_style))
    return flowables
