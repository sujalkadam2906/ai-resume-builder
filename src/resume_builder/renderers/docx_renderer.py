"""Multi-Template python-docx Resume Renderer matching Preview and PDF design tokens."""

from pathlib import Path
from typing import Any
import docx
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

from ..content.manifest import ResumeContentManifest
from ..utils.text_cleaner import normalize_url
from .templates import resolve_template_spec


def _hex_to_rgb(hex_str: str) -> RGBColor:
    clean = (hex_str or "#1E293B").lstrip("#")
    return RGBColor(int(clean[0:2], 16), int(clean[2:4], 16), int(clean[4:6], 16))


def add_hyperlink(
    paragraph,
    text: str,
    url: str,
    color_rgb: RGBColor,
    font_name: str = "Times New Roman",
    underline: bool = True,
):
    """Add a clickable hyperlink to a python-docx paragraph."""
    norm_url = normalize_url(url)
    if not norm_url:
        run = paragraph.add_run(text)
        run.font.name = font_name
        if color_rgb:
            run.font.color.rgb = color_rgb
        if underline:
            run.font.underline = True
        return run

    part = paragraph.part
    r_id = part.relate_to(norm_url, docx.opc.constants.RELATIONSHIP_TYPE.HYPERLINK, is_external=True)

    hyperlink = OxmlElement("w:hyperlink")
    hyperlink.set(qn("r:id"), r_id)

    new_run = OxmlElement("w:r")
    rPr = OxmlElement("w:rPr")

    rFonts = OxmlElement("w:rFonts")
    rFonts.set(qn("w:ascii"), font_name)
    rFonts.set(qn("w:hAnsi"), font_name)
    rPr.append(rFonts)

    if color_rgb:
        c = OxmlElement("w:color")
        c.set(qn("w:val"), f"{color_rgb[0]:02X}{color_rgb[1]:02X}{color_rgb[2]:02X}")
        rPr.append(c)

    if underline:
        u = OxmlElement("w:u")
        u.set(qn("w:val"), "single")
        rPr.append(u)

    new_run.append(rPr)
    new_run.text = text
    hyperlink.append(new_run)
    paragraph._p.append(hyperlink)


def style_section_heading_borders(
    paragraph,
    fill_hex: str | None,
    left_hex: str | None,
    bottom_hex: str,
):
    """Applies template-specific heading borders and optional shading."""
    pPr = paragraph._p.get_or_add_pPr()
    pBdr = OxmlElement("w:pBdr")

    if left_hex:
        left = OxmlElement("w:left")
        left.set(qn("w:val"), "single")
        left.set(qn("w:sz"), "16")
        left.set(qn("w:space"), "4")
        left.set(qn("w:color"), left_hex.lstrip("#"))
        pBdr.append(left)

    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), "8")
    bottom.set(qn("w:space"), "2")
    bottom.set(qn("w:color"), bottom_hex.lstrip("#"))
    pBdr.append(bottom)

    pPr.append(pBdr)

    if fill_hex:
        shd = OxmlElement("w:shd")
        shd.set(qn("w:val"), "clear")
        shd.set(qn("w:color"), "auto")
        shd.set(qn("w:fill"), fill_hex.lstrip("#"))
        pPr.append(shd)


def set_paragraph_bottom_border(paragraph, color_hex: str, sz: str = "6"):
    pPr = paragraph._p.get_or_add_pPr()
    pBdr = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), sz)
    bottom.set(qn("w:space"), "2")
    bottom.set(qn("w:color"), color_hex.lstrip("#"))
    pBdr.append(bottom)
    pPr.append(pBdr)


def add_docx_page_border(section, color_hex: str, sz: str = "12"):
    sectPr = section._sectPr
    pgBorders = OxmlElement("w:pgBorders")
    pgBorders.set(qn("w:offsetFrom"), "page")
    for b_name in ("top", "left", "bottom", "right"):
        b = OxmlElement(f"w:{b_name}")
        b.set(qn("w:val"), "single")
        b.set(qn("w:sz"), sz)
        b.set(qn("w:space"), "22")
        b.set(qn("w:color"), color_hex.lstrip("#"))
        pgBorders.append(b)
    sectPr.append(pgBorders)


def render_docx(manifest: ResumeContentManifest, output_path: Path) -> Path:
    """Renders the resume to DOCX format matching the selected curated template_id and theme_config."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    spec = resolve_template_spec(
        getattr(manifest, "template_id", "modern_professional"),
        getattr(manifest, "theme_config", None),
    )

    doc = docx.Document()
    section = doc.sections[0]
    section.top_margin = Inches(0.44)
    section.bottom_margin = Inches(0.44)
    section.left_margin = Inches(0.55)
    section.right_margin = Inches(0.55)
    section.page_width = Inches(8.27)
    section.page_height = Inches(11.69)

    if spec.show_page_border:
        add_docx_page_border(section, color_hex=spec.primary_hex, sz="12")

    font_name = "Calibri" if spec.font_family == "sans" else "Times New Roman"
    color_primary = _hex_to_rgb(spec.primary_hex)
    color_accent = _hex_to_rgb(spec.accent_hex)
    color_body = _hex_to_rgb(spec.body_text_hex)
    color_gray = _hex_to_rgb(spec.secondary_text_hex)
    color_hyperlink = _hex_to_rgb(spec.hyperlink_hex)
    header_align = WD_ALIGN_PARAGRAPH.LEFT if spec.header_alignment == "left" else WD_ALIGN_PARAGRAPH.CENTER

    p_info = manifest.personal_info
    links = manifest.links

    # 1. Header
    p_name = doc.add_paragraph()
    p_name.alignment = header_align
    p_name.paragraph_format.space_before = Pt(0)
    p_name.paragraph_format.space_after = Pt(1)
    r_name = p_name.add_run(p_info.display_name or p_info.full_name)
    r_name.font.name = font_name
    r_name.font.size = Pt(20)
    r_name.font.bold = True
    r_name.font.color.rgb = color_primary

    if manifest.headline:
        p_title = doc.add_paragraph()
        p_title.alignment = header_align
        p_title.paragraph_format.space_before = Pt(0)
        p_title.paragraph_format.space_after = Pt(2)
        r_title = p_title.add_run(manifest.headline)
        r_title.font.name = font_name
        r_title.font.size = Pt(10.5)
        r_title.font.bold = True
        r_title.font.color.rgb = color_accent

    p_con = doc.add_paragraph()
    p_con.alignment = header_align
    p_con.paragraph_format.space_before = Pt(0)
    p_con.paragraph_format.space_after = Pt(1)
    if p_info.phone:
        r_ph = p_con.add_run(f"{p_info.phone}   |   ")
        r_ph.font.name = font_name
        r_ph.font.size = Pt(8.8)
        r_ph.font.color.rgb = color_gray
    if p_info.email:
        add_hyperlink(p_con, p_info.email, f"mailto:{p_info.email}", color_rgb=color_hyperlink, font_name=font_name)
    if p_info.location:
        r_loc = p_con.add_run(f"   |   {p_info.location}")
        r_loc.font.name = font_name
        r_loc.font.size = Pt(8.8)
        r_loc.font.color.rgb = color_gray

    p_links = doc.add_paragraph()
    p_links.alignment = header_align
    p_links.paragraph_format.space_before = Pt(0)
    p_links.paragraph_format.space_after = Pt(3)

    def _get_link_field(item: Any, field: str, default: str = "") -> str:
        if isinstance(item, dict):
            return item.get(field, default) or default
        return getattr(item, field, default) or default

    li_item = getattr(links, "linkedin", None) if hasattr(links, "linkedin") else (links.get("linkedin") if isinstance(links, dict) else None)
    gh_item = getattr(links, "github", None) if hasattr(links, "github") else (links.get("github") if isinstance(links, dict) else None)
    pf_item = getattr(links, "portfolio", None) if hasattr(links, "portfolio") else (links.get("portfolio") if isinstance(links, dict) else None)

    link_tuples = []
    for item, def_dom in ((li_item, "linkedin.com/in"), (gh_item, "github.com"), (pf_item, None)):
        u = _get_link_field(item, "url", "")
        d = _get_link_field(item, "display", "")
        norm = normalize_url(u, default_domain=def_dom, fallback=d)
        if norm or d:
            link_tuples.append((d or u, norm))

    for i, (lbl, norm_url) in enumerate(link_tuples):
        if i > 0:
            r_sep = p_links.add_run("   |   ")
            r_sep.font.name = font_name
            r_sep.font.size = Pt(8.8)
            r_sep.font.color.rgb = color_gray
        add_hyperlink(p_links, lbl, norm_url, color_rgb=color_hyperlink, font_name=font_name)

    set_paragraph_bottom_border(p_links, color_hex=spec.divider_hex, sz="4")

    def add_section_heading(title: str):
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(4)
        p.paragraph_format.space_after = Pt(1)
        r = p.add_run(title.upper())
        r.font.name = font_name
        r.font.size = Pt(10.5)
        r.font.bold = True
        r.font.color.rgb = color_primary
        style_section_heading_borders(
            p,
            fill_hex=spec.heading_bg_hex,
            left_hex=spec.accent_hex if spec.heading_style == "shaded_bar" else None,
            bottom_hex=spec.accent_hex if spec.heading_style in ("shaded_bar", "clean_rule", "caps_accent") else spec.primary_hex,
        )
        return p

    default_order = spec.default_section_order or [
        "summary", "skills", "projects", "professional_development", "education", "experience", "certifications"
    ]
    raw_order = manifest.section_order if manifest.section_order else default_order
    hidden = set((manifest.theme_config or {}).get("hidden_sections") or [])
    seen = set()
    ordered_keys = []
    for k in list(raw_order) + default_order:
        if k not in seen and k not in hidden:
            seen.add(k)
            ordered_keys.append(k)

    for sec_key in ordered_keys:
        if sec_key == "summary" and manifest.summary:
            add_section_heading("PROFESSIONAL SUMMARY")
            p_sum = doc.add_paragraph()
            p_sum.paragraph_format.space_before = Pt(1)
            p_sum.paragraph_format.space_after = Pt(2)
            r_sum = p_sum.add_run(manifest.summary)
            r_sum.font.name = font_name
            r_sum.font.size = Pt(9.6)
            r_sum.font.color.rgb = color_body

        elif sec_key == "skills" and manifest.ordered_skills:
            non_empty = {k: v for k, v in manifest.ordered_skills.items() if v}
            if non_empty:
                add_section_heading("TECHNICAL SKILLS")
                for cat_name, skill_items in non_empty.items():
                    p_sk = doc.add_paragraph()
                    p_sk.paragraph_format.space_before = Pt(0)
                    p_sk.paragraph_format.space_after = Pt(1)
                    r_c = p_sk.add_run(f"{cat_name}: ")
                    r_c.font.name = font_name
                    r_c.font.size = Pt(9.0)
                    r_c.font.bold = True
                    r_c.font.color.rgb = color_primary
                    r_s = p_sk.add_run(", ".join(skill_items))
                    r_s.font.name = font_name
                    r_s.font.size = Pt(9.0)
                    r_s.font.color.rgb = color_body

        elif sec_key == "projects" and manifest.projects:
            add_section_heading("PROJECTS")
            for proj in manifest.projects:
                p_pj = doc.add_paragraph()
                p_pj.paragraph_format.space_before = Pt(2)
                p_pj.paragraph_format.space_after = Pt(0)
                r_pt = p_pj.add_run(proj.title)
                r_pt.font.name = font_name
                r_pt.font.size = Pt(10.0)
                r_pt.font.bold = True
                r_pt.font.color.rgb = color_primary

                valid_links = []
                for l in (proj.links or []):
                    l_url = l.get("url") if isinstance(l, dict) else getattr(l, "url", "")
                    l_label = l.get("label") if isinstance(l, dict) else getattr(l, "label", "")
                    norm_url = normalize_url(l_url)
                    if norm_url:
                        clean_lbl = (l_label or "").strip("[] ").strip()
                        low = clean_lbl.lower()
                        if low in ("demo", "live", "live demo", "website", "app"):
                            clean_lbl = "Live Demo"
                        elif low in ("github", "code", "repo", "repository"):
                            clean_lbl = "GitHub"
                        elif not clean_lbl:
                            clean_lbl = "Link"
                        valid_links.append((clean_lbl, norm_url))

                if valid_links:
                    p_pj.add_run("   ")
                    for idx, (lbl, url) in enumerate(valid_links):
                        if idx > 0:
                            r_sep = p_pj.add_run(" | ")
                            r_sep.font.name = font_name
                            r_sep.font.size = Pt(9.5)
                            r_sep.font.color.rgb = color_body
                        add_hyperlink(p_pj, lbl, url, color_rgb=color_hyperlink, font_name=font_name, underline=True)

                if proj.subtitle:
                    p_st = doc.add_paragraph()
                    p_st.paragraph_format.space_before = Pt(0)
                    p_st.paragraph_format.space_after = Pt(0)
                    r_ps = p_st.add_run(proj.subtitle.replace(",", " · "))
                    r_ps.font.name = font_name
                    r_ps.font.size = Pt(9.2)
                    r_ps.font.color.rgb = color_gray

                for b in (proj.bullets or [])[:3]:
                    p_b = doc.add_paragraph(style="List Bullet")
                    p_b.paragraph_format.space_before = Pt(0)
                    p_b.paragraph_format.space_after = Pt(0.5)
                    r_b = p_b.add_run(b)
                    r_b.font.name = font_name
                    r_b.font.size = Pt(9.6)
                    r_b.font.color.rgb = color_body

        elif sec_key == "professional_development" and manifest.professional_development:
            add_section_heading("PROFESSIONAL DEVELOPMENT & JOB SIMULATIONS")
            for pd in manifest.professional_development:
                p_pd = doc.add_paragraph()
                p_pd.paragraph_format.space_before = Pt(1.5)
                p_pd.paragraph_format.space_after = Pt(0)
                r_pdt = p_pd.add_run(pd.title)
                r_pdt.font.name = font_name
                r_pdt.font.size = Pt(9.8)
                r_pdt.font.bold = True
                r_pdt.font.color.rgb = color_primary

                if getattr(pd, "date", None):
                    r_pdd = p_pd.add_run(f" — {pd.date}")
                    r_pdd.font.name = font_name
                    r_pdd.font.size = Pt(8.8)
                    r_pdd.font.italic = True
                    r_pdd.font.color.rgb = color_gray

                for b in (pd.bullets or [])[:2]:
                    p_pdb = doc.add_paragraph(style="List Bullet")
                    p_pdb.paragraph_format.space_before = Pt(0)
                    p_pdb.paragraph_format.space_after = Pt(0.5)
                    r_b = p_pdb.add_run(b)
                    r_b.font.name = font_name
                    r_b.font.size = Pt(9.6)
                    r_b.font.color.rgb = color_body

        elif sec_key == "education" and manifest.education:
            add_section_heading("EDUCATION")
            for edu in manifest.education:
                p_e = doc.add_paragraph()
                p_e.paragraph_format.space_before = Pt(1)
                p_e.paragraph_format.space_after = Pt(1)
                degree_clean = (edu.degree or "Degree").strip()
                r_deg = p_e.add_run(f"{degree_clean} | ")
                r_deg.font.name = font_name
                r_deg.font.size = Pt(9.6)
                r_deg.font.bold = True
                r_deg.font.color.rgb = color_primary

                inst_line = f"{edu.institution}" + (f" ({edu.duration})" if edu.duration else "")
                r_inst = p_e.add_run(inst_line)
                r_inst.font.name = font_name
                r_inst.font.size = Pt(9.6)
                r_inst.font.color.rgb = color_body

                if edu.cgpa:
                    cgpa_str = edu.cgpa if "/" in edu.cgpa else f"{edu.cgpa}/10"
                    r_cgpa = p_e.add_run(f"   |   CGPA: {cgpa_str}")
                    r_cgpa.font.name = font_name
                    r_cgpa.font.size = Pt(9.6)
                    r_cgpa.font.bold = True
                    r_cgpa.font.color.rgb = color_body

        elif sec_key == "experience" and (manifest.leadership or manifest.achievements):
            add_section_heading("LEADERSHIP & ACHIEVEMENTS")
            for lead in (manifest.leadership or []):
                p_l = doc.add_paragraph(style="List Bullet")
                p_l.paragraph_format.space_before = Pt(0)
                p_l.paragraph_format.space_after = Pt(0.5)
                r_lt = p_l.add_run(f"{lead.role} — {lead.organization}: ")
                r_lt.font.name = font_name
                r_lt.font.size = Pt(9.6)
                r_lt.font.bold = True
                r_lt.font.color.rgb = color_primary
                desc = getattr(lead, "description", "") or ""
                r_ld = p_l.add_run(desc)
                r_ld.font.name = font_name
                r_ld.font.size = Pt(9.6)
                r_ld.font.color.rgb = color_body

            target_phrase = "EPJ Web of Conferences (2026)"
            doi_url = "https://doi.org/10.1051/epjconf/202635501004"
            for ach in (manifest.achievements or []):
                p_a = doc.add_paragraph(style="List Bullet")
                p_a.paragraph_format.space_before = Pt(0)
                p_a.paragraph_format.space_after = Pt(0.5)
                r_at = p_a.add_run(f"{ach.title}: ")
                r_at.font.name = font_name
                r_at.font.size = Pt(9.6)
                r_at.font.bold = True
                r_at.font.color.rgb = color_primary
                desc = ach.description or ""
                if target_phrase in desc:
                    parts = desc.split(target_phrase)
                    r_before = p_a.add_run(parts[0])
                    r_before.font.name = font_name
                    r_before.font.size = Pt(9.6)
                    r_before.font.color.rgb = color_body
                    add_hyperlink(p_a, target_phrase, doi_url, color_rgb=color_hyperlink, font_name=font_name, underline=True)
                    if len(parts) > 1:
                        r_after = p_a.add_run(parts[1])
                        r_after.font.name = font_name
                        r_after.font.size = Pt(9.6)
                        r_after.font.color.rgb = color_body
                else:
                    r_ad = p_a.add_run(desc)
                    r_ad.font.name = font_name
                    r_ad.font.size = Pt(9.6)
                    r_ad.font.color.rgb = color_body

        elif sec_key == "certifications" and manifest.certifications:
            add_section_heading("CERTIFICATIONS")
            p_cert = doc.add_paragraph()
            p_cert.paragraph_format.space_before = Pt(1)
            p_cert.paragraph_format.space_after = Pt(1)
            r_c = p_cert.add_run(" · ".join(c for c in manifest.certifications if c))
            r_c.font.name = font_name
            r_c.font.size = Pt(9.6)
            r_c.font.color.rgb = color_body

    doc.save(str(output_path))
    return output_path
