"""ReportLab A4 PDF Renderer for Professional Cover Letters with Single-Page Parity."""

from __future__ import annotations

from pathlib import Path
import re
from typing import Any, Dict, List

import pypdf
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.platypus import HRFlowable, Paragraph, SimpleDocTemplate, Spacer

from ..utils.text_cleaner import escape_xml, escape_xml_attr, normalize_url


A4_WIDTH_PT, A4_HEIGHT_PT = A4  # 595.27 x 841.89 pt
MARGIN_H_PT = 54.0  # 0.75 in
MARGIN_V_PT = 46.0  # ~0.64 in

COLOR_PRIMARY = colors.HexColor("#174A45")
COLOR_ACCENT = colors.HexColor("#C47A42")
COLOR_TEXT = colors.HexColor("#1E293B")
COLOR_MUTED = colors.HexColor("#475569")
COLOR_LINK = colors.HexColor("#1D4ED8")


def build_safe_cover_letter_filename(company_name: str, job_title: str) -> str:
    """Create sanitized Company_JobTitle_Cover_Letter.pdf filename."""

    def _slug(val: str, fallback: str) -> str:
        cleaned = re.sub(r"[^A-Za-z0-9]+", "_", (val or "").strip()).strip("_")
        return cleaned[:40] if cleaned else fallback

    comp = _slug(company_name, "Company")
    role = _slug(job_title, "Role")
    return f"{comp}_{role}_Cover_Letter.pdf"


def _build_flowables(sections: Dict[str, Any], compact: bool = False) -> List[Any]:
    base_styles = getSampleStyleSheet()["Normal"]
    header = sections.get("header") or {}

    font_body = 10.0 if compact else 10.5
    leading_body = 13.6 if compact else 14.8
    para_gap = 6.5 if compact else 9.0

    style_name = ParagraphStyle(
        "CLName",
        parent=base_styles,
        fontName="Times-Bold",
        fontSize=16.5,
        leading=20.0,
        textColor=COLOR_PRIMARY,
        spaceAfter=2,
    )
    style_contact = ParagraphStyle(
        "CLContact",
        parent=base_styles,
        fontName="Times-Roman",
        fontSize=9.2,
        leading=12.5,
        textColor=COLOR_MUTED,
        spaceAfter=2,
    )
    style_meta = ParagraphStyle(
        "CLMeta",
        parent=base_styles,
        fontName="Times-Roman",
        fontSize=font_body,
        leading=leading_body,
        textColor=COLOR_TEXT,
        spaceAfter=2,
    )
    style_subject = ParagraphStyle(
        "CLSubject",
        parent=base_styles,
        fontName="Times-Bold",
        fontSize=font_body,
        leading=leading_body,
        textColor=COLOR_PRIMARY,
        spaceBefore=4,
        spaceAfter=8 if compact else 10,
    )
    style_body = ParagraphStyle(
        "CLBody",
        parent=base_styles,
        fontName="Times-Roman",
        fontSize=font_body,
        leading=leading_body,
        textColor=COLOR_TEXT,
        alignment=0,  # left-aligned ragged-right for clean readability
        spaceAfter=para_gap,
    )
    style_sign = ParagraphStyle(
        "CLSign",
        parent=base_styles,
        fontName="Times-Bold",
        fontSize=font_body,
        leading=leading_body,
        textColor=COLOR_PRIMARY,
        spaceBefore=2,
    )

    flow: List[Any] = []

    full_name = (header.get("full_name") or sections.get("signature_name") or "Candidate").strip()
    flow.append(Paragraph(escape_xml(full_name), style_name))

    contact_parts: List[str] = []
    if header.get("email"):
        em = escape_xml(header["email"])
        contact_parts.append(f'<a href="mailto:{escape_xml_attr(header["email"])}" color="#1D4ED8">{em}</a>')
    if header.get("phone"):
        contact_parts.append(escape_xml(header["phone"]))
    if header.get("location"):
        contact_parts.append(escape_xml(header["location"]))

    for label, key in (("LinkedIn", "linkedin"), ("GitHub", "github"), ("Portfolio", "portfolio")):
        raw_val = (header.get(key) or "").strip()
        if raw_val:
            href = normalize_url(raw_val)
            contact_parts.append(f'<a href="{escape_xml_attr(href)}" color="#1D4ED8">{escape_xml(raw_val)}</a>')

    if contact_parts:
        flow.append(Paragraph(" &nbsp;|&nbsp; ".join(contact_parts), style_contact))

    flow.append(Spacer(1, 5))
    flow.append(HRFlowable(width="100%", thickness=1.1, color=COLOR_ACCENT, spaceAfter=12 if compact else 15))

    if sections.get("date_str"):
        flow.append(Paragraph(escape_xml(str(sections["date_str"])), style_meta))
        flow.append(Spacer(1, 6 if compact else 8))

    recipient = (sections.get("recipient_name") or "Hiring Manager").strip()
    flow.append(Paragraph(escape_xml(recipient), style_meta))
    company = (sections.get("company_name") or "").strip()
    if company and company != "Hiring Team":
        flow.append(Paragraph(escape_xml(company), style_meta))

    flow.append(Spacer(1, 6 if compact else 8))
    if sections.get("subject"):
        flow.append(Paragraph(f"<b>Subject:</b> {escape_xml(str(sections['subject']))}", style_subject))

    salutation = (sections.get("salutation") or f"Dear {recipient},").strip()
    flow.append(Paragraph(escape_xml(salutation), style_body))

    paragraphs: List[str] = []
    for p in [
        sections.get("opening"),
        *(sections.get("body_paragraphs") or []),
        sections.get("value_proposition"),
        sections.get("closing"),
    ]:
        cleaned = str(p or "").strip()
        if cleaned:
            paragraphs.append(cleaned)

    for p in paragraphs:
        formatted = escape_xml(p).replace("\n", "<br/>")
        flow.append(Paragraph(formatted, style_body))

    flow.append(Spacer(1, 4 if compact else 6))
    sign_off = (sections.get("sign_off") or "Sincerely,").strip()
    sig_name = (sections.get("signature_name") or full_name).strip()
    flow.append(Paragraph(escape_xml(sign_off), style_meta))
    flow.append(Paragraph(escape_xml(sig_name), style_sign))

    return flow


def render_cover_letter_pdf(
    sections: Dict[str, Any],
    output_path: Path,
) -> Dict[str, Any]:
    """Render an A4 business cover letter PDF with auto single-page spacing calibration."""
    output_path.parent.mkdir(parents=True, exist_ok=True)

    for compact in (False, True):
        doc = SimpleDocTemplate(
            str(output_path),
            pagesize=A4,
            leftMargin=MARGIN_H_PT,
            rightMargin=MARGIN_H_PT,
            topMargin=MARGIN_V_PT,
            bottomMargin=MARGIN_V_PT,
            title=str(sections.get("subject") or "Cover Letter"),
            author=str((sections.get("header") or {}).get("full_name") or "FormaCV Candidate"),
        )
        doc.build(_build_flowables(sections, compact=compact))
        reader = pypdf.PdfReader(str(output_path))
        page_count = len(reader.pages)
        if page_count == 1 or compact:
            return {"page_count": page_count, "compact_mode": compact, "path": str(output_path)}

    return {"page_count": 1, "compact_mode": True, "path": str(output_path)}
