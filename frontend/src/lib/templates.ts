import type { ResumeTemplateSpec } from "@/types/api";

export const RESUME_TEMPLATES: ResumeTemplateSpec[] = [
  {
    id: "modern_professional",
    name: "Modern Professional",
    category: "Modern Professional",
    description:
      "Clean single-column layout in deep slate & indigo accents with crisp hairline dividers and modern sans-serif typography.",
    ats_compatibility_note:
      "High ATS compatibility: single-column flow, standard hierarchy, zero decorative borders.",
    is_ats_recommended: true,
    primary_hex: "#0F172A",
    accent_hex: "#4338CA",
    heading_bg_hex: null,
    divider_hex: "#CBD5E1",
    font_family: "sans",
    heading_style: "clean_rule",
    header_alignment: "left",
    show_page_border: false,
    default_section_order: [
      "summary",
      "skills",
      "projects",
      "experience",
      "professional_development",
      "education",
      "certifications",
    ],
  },
  {
    id: "minimal_ats",
    name: "Minimal ATS",
    category: "Minimal ATS",
    description:
      "Strict black-and-white classic typography engineered specifically for legacy and enterprise Applicant Tracking Systems.",
    ats_compatibility_note:
      "Maximum ATS compatibility: pure monochrome, classic Times serif, zero fills or borders.",
    is_ats_recommended: true,
    primary_hex: "#111827",
    accent_hex: "#111827",
    heading_bg_hex: null,
    divider_hex: "#9CA3AF",
    font_family: "serif",
    heading_style: "underline",
    header_alignment: "center",
    show_page_border: false,
    default_section_order: [
      "summary",
      "skills",
      "experience",
      "projects",
      "education",
      "professional_development",
      "certifications",
    ],
  },
  {
    id: "executive",
    name: "Executive Editorial",
    category: "Executive",
    description:
      "Authoritative editorial serif layout pairing deep charcoal typography with restrained warm bronze horizontal rules.",
    ats_compatibility_note:
      "High ATS compatibility: clean single-column sequence suitable for senior engineering & leadership roles.",
    is_ats_recommended: true,
    primary_hex: "#1E293B",
    accent_hex: "#9A7B4F",
    heading_bg_hex: "#F8FAFC",
    divider_hex: "#CBD5E1",
    font_family: "serif",
    heading_style: "caps_accent",
    header_alignment: "center",
    show_page_border: false,
    default_section_order: [
      "summary",
      "experience",
      "projects",
      "skills",
      "education",
      "professional_development",
      "certifications",
    ],
  },
  {
    id: "technical_engineer",
    name: "Technical / Software Engineer",
    category: "Technical / Software Engineer",
    description:
      "Developer-focused compact hierarchy elevating Skills & Systems Projects with cobalt blue accents.",
    ats_compatibility_note:
      "High ATS compatibility: linear section hierarchy prioritizing technical stack readability.",
    is_ats_recommended: true,
    primary_hex: "#0F172A",
    accent_hex: "#2563EB",
    heading_bg_hex: "#EFF6FF",
    divider_hex: "#BFDBFE",
    font_family: "sans",
    heading_style: "shaded_bar",
    header_alignment: "left",
    show_page_border: false,
    default_section_order: [
      "summary",
      "skills",
      "projects",
      "experience",
      "education",
      "professional_development",
      "certifications",
    ],
  },
  {
    id: "classic_corporate",
    name: "Classic Framed Corporate",
    category: "Classic Corporate",
    description:
      "Formal bordered layout in Deep Teal & Warm Copper with subtle pale-mint section banners.",
    ats_compatibility_note:
      "Good ATS compatibility: text stays single-column; optional outer frame border is safe in modern parsers (use Minimal ATS if applying to very strict legacy systems).",
    is_ats_recommended: true,
    primary_hex: "#174A45",
    accent_hex: "#C47A42",
    heading_bg_hex: "#E9F0ED",
    divider_hex: "#D4DFD9",
    font_family: "serif",
    heading_style: "shaded_bar",
    header_alignment: "center",
    show_page_border: true,
    default_section_order: [
      "summary",
      "skills",
      "projects",
      "professional_development",
      "education",
      "experience",
      "certifications",
    ],
  },
  {
    id: "academic_graduate",
    name: "Academic & Graduate",
    category: "Graduate / Fresher",
    description:
      "Education-forward layout highlighting academic credentials, research publications, and technical projects first.",
    ats_compatibility_note:
      "High ATS compatibility: standard single-column academic sequence ideal for fresh graduates and research roles.",
    is_ats_recommended: true,
    primary_hex: "#1E1B4B",
    accent_hex: "#4F46E5",
    heading_bg_hex: null,
    divider_hex: "#E5E7EB",
    font_family: "serif",
    heading_style: "clean_rule",
    header_alignment: "center",
    show_page_border: false,
    default_section_order: [
      "summary",
      "education",
      "skills",
      "projects",
      "experience",
      "professional_development",
      "certifications",
    ],
  },
];

export function resolveTemplateSpec(
  templateId?: string | null,
  themeConfig?: Record<string, any> | null
): ResumeTemplateSpec {
  const base =
    RESUME_TEMPLATES.find((t) => t.id === templateId) || RESUME_TEMPLATES[0];
  const cfg = themeConfig || {};
  const hexOk = (v: any) => typeof v === "string" && /^#[0-9A-Fa-f]{6}$/.test(v);

  return {
    ...base,
    primary_hex: hexOk(cfg.primary_color) ? cfg.primary_color : base.primary_hex,
    accent_hex: hexOk(cfg.accent_color) ? cfg.accent_color : base.accent_hex,
    font_family: cfg.font_family === "serif" || cfg.font_family === "sans" ? cfg.font_family : base.font_family,
    show_page_border:
      typeof cfg.show_page_border === "boolean" ? cfg.show_page_border : base.show_page_border,
    header_alignment:
      cfg.header_alignment === "left" || cfg.header_alignment === "center"
        ? cfg.header_alignment
        : base.header_alignment,
  };
}
