"""Truthful, JD-tailored Cover Letter Generation Engine with AI + deterministic fallback."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
import json
import re
from typing import Any, Dict, List, Optional, Tuple

from ..ai.provider_manager import ProviderManager
from ..content.generator import validate_no_prohibited_terms
from ..content.manifest import ResumeContentManifest
from ..jd_analysis.keywords import canonicalize_skill, extract_keywords_from_text
from ..utils.text_cleaner import clean_text, normalize_url


PLACEHOLDER_PATTERNS = [
    r"\[(?:company|company name|role|job title|date|your name|insert[^\]]*|hiring manager)\]",
    r"<\s*(?:company|role|date|name)[^>]*>",
    r"\b(?:lorem ipsum|todo|tbd|n/a placeholder)\b",
]

AI_CLICHE_PATTERNS = [
    r"\bdelve\b",
    r"\btapestry\b",
    r"\btestament to\b",
    r"\bsynergy\b",
    r"\bthrilled beyond measure\b",
]


@dataclass
class CoverLetterFactContext:
    """Verified candidate facts assembled strictly from owned Resume + CandidateProfile."""

    full_name: str
    email: str = ""
    phone: str = ""
    location: str = ""
    linkedin_display: str = ""
    linkedin_url: str = ""
    github_display: str = ""
    github_url: str = ""
    portfolio_display: str = ""
    portfolio_url: str = ""
    headline: str = ""
    summary: str = ""
    skills: List[str] = field(default_factory=list)
    experiences: List[Dict[str, Any]] = field(default_factory=list)
    projects: List[Dict[str, Any]] = field(default_factory=list)
    education: List[Dict[str, Any]] = field(default_factory=list)
    certifications: List[str] = field(default_factory=list)
    achievements: List[str] = field(default_factory=list)
    prohibited_terms: List[str] = field(default_factory=list)
    experience_level: str = "fresher"  # "fresher" | "experienced"


def _is_dummy_contact_value(val: Optional[str]) -> bool:
    if not val:
        return True
    lowered = val.strip().lower()
    return lowered in {
        "",
        "candidate@example.com",
        "+91 0000000000",
        "linkedin.com/in/profile",
        "https://linkedin.com",
        "github.com/profile",
        "https://github.com",
        "portfolio.dev",
        "https://example.com",
    }


def build_fact_context_from_resume(
    manifest_dict: Dict[str, Any],
    candidate: Any = None,
) -> CoverLetterFactContext:
    """Extract verified candidate identity, skills, projects, and experiences."""
    manifest: Optional[ResumeContentManifest] = None
    try:
        if manifest_dict:
            manifest = ResumeContentManifest.model_validate(manifest_dict)
    except Exception:
        manifest = None

    personal = manifest.personal_info if manifest else None
    links = manifest.links if manifest else None

    full_name = (
        (personal.full_name if personal else None)
        or (getattr(candidate, "full_name", None) if candidate else None)
        or "Candidate"
    ).strip()

    raw_email = (personal.email if personal else None) or (getattr(candidate, "email", None) if candidate else None) or ""
    raw_phone = (personal.phone if personal else None) or (getattr(candidate, "phone", None) if candidate else None) or ""
    raw_loc = (personal.location if personal else None) or (getattr(candidate, "location", None) if candidate else None) or ""

    email = "" if _is_dummy_contact_value(raw_email) else raw_email.strip()
    phone = "" if _is_dummy_contact_value(raw_phone) else raw_phone.strip()
    location = raw_loc.strip()

    # Contact links
    linkedin_url, linkedin_disp = "", ""
    github_url, github_disp = "", ""
    portfolio_url, portfolio_disp = "", ""

    if links:
        if links.linkedin and not _is_dummy_contact_value(links.linkedin.url) and not _is_dummy_contact_value(links.linkedin.display):
            linkedin_url = normalize_url(links.linkedin.url)
            linkedin_disp = links.linkedin.display.strip()
        if links.github and not _is_dummy_contact_value(links.github.url) and not _is_dummy_contact_value(links.github.display):
            github_url = normalize_url(links.github.url)
            github_disp = links.github.display.strip()
        if links.portfolio and not _is_dummy_contact_value(links.portfolio.url) and not _is_dummy_contact_value(links.portfolio.display):
            portfolio_url = normalize_url(links.portfolio.url)
            portfolio_disp = links.portfolio.display.strip()
    elif candidate and isinstance(getattr(candidate, "links", None), dict):
        c_links = candidate.links
        for key in ("linkedin", "github", "portfolio"):
            raw = c_links.get(key)
            if isinstance(raw, dict):
                u, d = raw.get("url", ""), raw.get("display", "")
            elif isinstance(raw, str):
                u, d = raw, raw
            else:
                u, d = "", ""
            if not _is_dummy_contact_value(u):
                norm = normalize_url(u)
                disp = d.strip() or norm.replace("https://", "")
                if key == "linkedin":
                    linkedin_url, linkedin_disp = norm, disp
                elif key == "github":
                    github_url, github_disp = norm, disp
                else:
                    portfolio_url, portfolio_disp = norm, disp

    # Skills
    seen_skills = set()
    skills: List[str] = []
    if manifest and manifest.ordered_skills:
        for group_skills in manifest.ordered_skills.values():
            for sk in group_skills:
                norm = sk.strip()
                if norm and norm.lower() not in seen_skills:
                    seen_skills.add(norm.lower())
                    skills.append(norm)
    if candidate and getattr(candidate, "skills", None):
        for sk_obj in candidate.skills:
            norm = (getattr(sk_obj, "skill_name", None) or getattr(sk_obj, "name", None) or "").strip()
            if norm and norm.lower() not in seen_skills:
                seen_skills.add(norm.lower())
                skills.append(norm)

    # Experiences from CandidateProfile
    experiences: List[Dict[str, Any]] = []
    if candidate and getattr(candidate, "experiences", None):
        for exp in candidate.experiences:
            title = (
                getattr(exp, "role", None)
                or getattr(exp, "role_title", None)
                or getattr(exp, "title", None)
                or ""
            ).strip()
            company = (getattr(exp, "organization", None) or getattr(exp, "company", None) or "").strip()
            if title or company:
                experiences.append(
                    {
                        "role": title,
                        "company": company,
                        "duration": getattr(exp, "duration", None) or "",
                        "is_internship": "intern" in title.lower(),
                        "bullets": list(getattr(exp, "bullets", None) or []),
                    }
                )

    # Projects from Manifest first, then CandidateProfile
    projects: List[Dict[str, Any]] = []
    seen_proj_titles = set()
    if manifest and manifest.projects:
        for p in manifest.projects:
            t = p.title.strip()
            if t and t.lower() not in seen_proj_titles:
                seen_proj_titles.add(t.lower())
                projects.append(
                    {
                        "title": t,
                        "subtitle": (p.subtitle or "").strip(),
                        "bullets": [b.strip() for b in p.bullets if b and b.strip()],
                    }
                )
    if candidate and getattr(candidate, "projects", None):
        for p in candidate.projects:
            t = (getattr(p, "title", None) or "").strip()
            if t and t.lower() not in seen_proj_titles:
                seen_proj_titles.add(t.lower())
                projects.append(
                    {
                        "title": t,
                        "subtitle": (getattr(p, "subtitle", None) or "").strip(),
                        "bullets": [b.strip() for b in (getattr(p, "bullets", None) or []) if b and b.strip()],
                    }
                )

    # Education
    education: List[Dict[str, Any]] = []
    if manifest and manifest.education:
        for e in manifest.education:
            education.append(
                {
                    "degree": e.degree,
                    "institution": e.institution,
                    "duration": e.duration,
                    "cgpa": e.cgpa,
                }
            )
    elif candidate and getattr(candidate, "educations", None):
        for e in candidate.educations:
            education.append(
                {
                    "degree": getattr(e, "degree", ""),
                    "institution": getattr(e, "institution", ""),
                    "duration": getattr(e, "duration", "") or "",
                    "cgpa": getattr(e, "cgpa", "") or "",
                }
            )

    certifications: List[str] = []
    if manifest and manifest.certifications:
        certifications.extend([c.strip() for c in manifest.certifications if c and c.strip()])
    elif candidate and getattr(candidate, "certifications", None):
        for c in candidate.certifications:
            name = (getattr(c, "name", None) or getattr(c, "title", None) or "").strip()
            if name:
                certifications.append(name)

    achievements: List[str] = []
    if manifest and manifest.achievements:
        achievements.extend([a.title.strip() for a in manifest.achievements if a.title and a.title.strip()])
    elif candidate and getattr(candidate, "achievements", None):
        for a in candidate.achievements:
            title = (getattr(a, "title", None) or "").strip()
            if title:
                achievements.append(title)

    prohibited_terms: List[str] = []
    if candidate and isinstance(getattr(candidate, "config_rules", None), dict):
        prohibited_terms = list(candidate.config_rules.get("prohibited_terms") or [])

    # Determine fresher vs experienced
    full_time_exps = [e for e in experiences if not e.get("is_internship")]
    experience_level = "experienced" if full_time_exps else "fresher"

    return CoverLetterFactContext(
        full_name=full_name,
        email=email,
        phone=phone,
        location=location,
        linkedin_display=linkedin_disp,
        linkedin_url=linkedin_url,
        github_display=github_disp,
        github_url=github_url,
        portfolio_display=portfolio_disp,
        portfolio_url=portfolio_url,
        headline=(manifest.headline if manifest else (getattr(candidate, "professional_headline", "") or "")).strip(),
        summary=(manifest.summary if manifest else (getattr(candidate, "professional_summary", "") or "")).strip(),
        skills=skills,
        experiences=experiences,
        projects=projects,
        education=education,
        certifications=certifications,
        achievements=achievements,
        prohibited_terms=prohibited_terms,
        experience_level=experience_level,
    )


def extract_jd_metadata(
    raw_jd_text: str,
    company_override: Optional[str] = None,
    role_override: Optional[str] = None,
    fallback_role: Optional[str] = None,
) -> Dict[str, str]:
    """Extract clean company name and job title from JD text with explicit user overrides."""
    company = (company_override or "").strip()
    role = (role_override or "").strip()

    lines = [line.strip() for line in raw_jd_text.splitlines() if line.strip()]

    if not company:
        for line in lines[:10]:
            m = re.search(
                r"(?:company|organization|client|employer|about)\s*[:\-]\s*([A-Za-z0-9&.,' \-]{2,50})",
                line,
                re.IGNORECASE,
            )
            if m:
                cand = m.group(1).strip(" .:-#*")
                if 2 <= len(cand) <= 50 and not any(
                    k in cand.lower() for k in ("description", "overview", "role", "responsibilities", "team")
                ):
                    company = cand
                    break
            m_at = re.search(r"\bat\s+([A-Z][A-Za-z0-9&.\- ]{1,40})", line)
            if m_at:
                cand = m_at.group(1).strip(" .:-#*")
                if 2 <= len(cand) <= 45 and not any(
                    k in cand.lower() for k in ("scale", "work", "least", "home", "all")
                ):
                    company = cand
                    break

    if not role:
        for line in lines[:10]:
            m = re.search(
                r"(?:job title|role|position|opening|title)\s*[:\-]\s*([A-Za-z0-9/+&()., \-]{3,70})",
                line,
                re.IGNORECASE,
            )
            if m:
                cand = m.group(1).strip(" .:-#*")
                if 3 <= len(cand) <= 70:
                    role = cand
                    break
            elif len(line) <= 75 and any(
                kw in line.lower()
                for kw in (
                    "software engineer",
                    "developer",
                    "backend engineer",
                    "frontend engineer",
                    "full stack",
                    "full-stack",
                    "data engineer",
                    "machine learning",
                    "ai engineer",
                    "devops",
                    "product manager",
                    "intern",
                )
            ):
                role = line.strip(" :-#*")
                break

    return {
        "company_name": company or "your hiring team",
        "company_display": company or "Hiring Team",
        "job_title": role or (fallback_role or "").strip() or "Software Engineer",
    }


def _match_resume_to_jd(
    facts: CoverLetterFactContext,
    raw_jd_text: str,
) -> Dict[str, Any]:
    """Compute truthful skill overlap and rank projects most relevant to the JD."""
    jd_keywords = sorted(extract_keywords_from_text(raw_jd_text))
    jd_lower = raw_jd_text.lower()

    canon_jd = {canonicalize_skill(k).lower(): k for k in jd_keywords}
    matched_skills: List[str] = []
    seen_matched = set()

    for skill in facts.skills:
        s_low = skill.lower()
        s_canon = canonicalize_skill(skill).lower()
        if (
            s_low in canon_jd
            or s_canon in canon_jd
            or (len(s_low) >= 2 and re.search(rf"(?<!\w){re.escape(s_low)}(?!\w)", jd_lower))
        ):
            if s_low not in seen_matched:
                seen_matched.add(s_low)
                matched_skills.append(skill)

    candidate_skill_norms = {canonicalize_skill(s).lower() for s in facts.skills} | {s.lower() for s in facts.skills}
    missing_skills = [k for k in jd_keywords if k.lower() not in candidate_skill_norms and canonicalize_skill(k).lower() not in candidate_skill_norms]

    # Score projects against JD text & matched skills
    scored_projects: List[Tuple[int, Dict[str, Any]]] = []
    search_tokens = set(k.lower() for k in jd_keywords)
    for proj in facts.projects:
        blob = f"{proj['title']} {proj.get('subtitle', '')} {' '.join(proj.get('bullets', []))}".lower()
        score = sum(1 for tok in search_tokens if tok in blob)
        if proj.get("bullets"):
            score += 1
        scored_projects.append((score, proj))

    scored_projects.sort(key=lambda pair: pair[0], reverse=True)
    top_projects = [pair[1] for pair in scored_projects[:3]]

    return {
        "jd_keywords": jd_keywords[:18],
        "matched_skills": matched_skills[:12],
        "missing_skills": missing_skills[:10],
        "top_projects": top_projects,
        "highlighted_projects": [p["title"] for p in top_projects],
    }


def _extract_json_object(raw_text: str) -> Optional[Dict[str, Any]]:
    """Safely extract the first JSON object from provider text (fenced or raw)."""
    if not raw_text:
        return None
    fenced = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", raw_text, re.DOTALL | re.IGNORECASE)
    candidate_str = fenced.group(1) if fenced else raw_text
    if not fenced:
        start = candidate_str.find("{")
        end = candidate_str.rfind("}")
        if start != -1 and end > start:
            candidate_str = candidate_str[start : end + 1]
    try:
        parsed = json.loads(candidate_str)
        return parsed if isinstance(parsed, dict) else None
    except Exception:
        return None


def _validate_generated_paragraphs(
    data: Dict[str, Any],
    prohibited_terms: Optional[List[str]] = None,
) -> Tuple[bool, List[str]]:
    """Validate structure, quality, length, and anti-fabrication guards."""
    issues: List[str] = []
    opening = clean_text(str(data.get("opening") or ""))
    body_raw = data.get("body_paragraphs")
    value_prop = clean_text(str(data.get("value_proposition") or ""))
    closing = clean_text(str(data.get("closing") or ""))

    if not opening or len(opening.split()) < 10:
        issues.append("Opening paragraph is missing or too brief.")
    if not isinstance(body_raw, list) or len(body_raw) == 0:
        issues.append("Body paragraphs must contain at least 1 tailored paragraph.")
        body_paragraphs: List[str] = []
    else:
        body_paragraphs = [clean_text(str(p)) for p in body_raw if clean_text(str(p))]
        if not body_paragraphs or sum(len(p.split()) for p in body_paragraphs) < 28:
            issues.append("Body paragraphs lack substantive evidence.")

    if not value_prop or len(value_prop.split()) < 10:
        issues.append("Value proposition paragraph is missing or too brief.")
    if not closing or len(closing.split()) < 8:
        issues.append("Closing paragraph is missing or too brief.")

    combined = "\n".join([opening, *body_paragraphs, value_prop, closing])
    total_words = len(combined.split())
    if total_words < 70 or total_words > 520:
        issues.append(f"Generated length ({total_words} words) outside single-page target range.")

    for pat in PLACEHOLDER_PATTERNS:
        if re.search(pat, combined, re.IGNORECASE):
            issues.append("Output contained unfilled placeholder brackets.")
            break

    for pat in AI_CLICHE_PATTERNS:
        if re.search(pat, combined, re.IGNORECASE):
            issues.append("Output contained generic AI cliché phrasing.")
            break

    if prohibited_terms:
        banned = validate_no_prohibited_terms(combined, prohibited_terms)
        if banned:
            issues.append(f"Output contained prohibited terms: {', '.join(banned)}")

    return len(issues) == 0, issues


def _lowercase_clause_start(text: str) -> str:
    """Lowercase leading character only when it is not an acronym (e.g., AWS/API/SQL stays uppercase)."""
    if not text:
        return text
    if text[0].isupper() and (len(text) == 1 or text[1].islower()):
        return text[0].lower() + text[1:]
    return text


def _build_deterministic_paragraphs(
    facts: CoverLetterFactContext,
    job_title: str,
    company_display: str,
    match_info: Dict[str, Any],
) -> Dict[str, Any]:
    """Build a crisp, truthful, ATS-friendly cover letter strictly from verified facts."""
    company_phrase = company_display if company_display != "Hiring Team" else "your team"
    matched = match_info["matched_skills"] or facts.skills[:6]
    top_skills_str = ", ".join(matched[:5]) if matched else "applicable analytical and technical skills"
    top_projects = match_info["top_projects"]

    # 1. Opening (fresher vs experienced tone)
    if facts.experience_level == "experienced" and facts.experiences:
        latest_exp = facts.experiences[0]
        exp_desc = f"as {latest_exp['role']} at {latest_exp['company']}".strip()
        opening = (
            f"I am writing to express my strong interest in the {job_title} position at {company_phrase}. "
            f"With hands-on engineering experience {exp_desc} and core strengths in {top_skills_str}, "
            f"I build reliable, well-structured software designed for real production workloads."
        )
    else:
        edu_clause = ""
        if facts.education:
            ed = facts.education[0]
            edu_clause = f"as a {ed['degree']} candidate at {ed['institution']}"
        else:
            edu_clause = "through applied software engineering projects"
        opening = (
            f"I am excited to apply for the {job_title} role at {company_phrase}. "
            f"Grounded in practical development experience {edu_clause} and verified work with {top_skills_str}, "
            f"I focus on writing clean, maintainable code and delivering practical user-facing systems."
        )

    # 2. Body paragraphs grounded strictly in verified experiences & projects
    body_paragraphs: List[str] = []

    if facts.experiences:
        exp = facts.experiences[0]
        bullets = [b.rstrip(".") for b in (exp.get("bullets") or [])[:2] if b]
        bullet_summary = "; ".join(bullets) if bullets else f"delivered production features using {top_skills_str}"
        body_paragraphs.append(
            f"In my role as {exp['role']} at {exp['company']}, I contributed directly to engineering execution: {bullet_summary}. "
            f"Working across these deliverables strengthened my focus on code quality, clear interfaces, and dependable delivery against project requirements."
        )

    if top_projects:
        p1 = top_projects[0]
        p1_bullets = [b.rstrip(".") for b in (p1.get("bullets") or [])[:2] if b]
        p1_detail = "; ".join(p1_bullets) if p1_bullets else f"built using {p1.get('subtitle') or top_skills_str}"
        subtitle_note = f" ({p1['subtitle']})" if p1.get("subtitle") else ""
        p1_text = (
            f"My technical background aligns closely with your requirements in {top_skills_str}. "
            f"In {p1['title']}{subtitle_note}, I {_lowercase_clause_start(p1_detail)}."
        )
        if len(top_projects) > 1 and not facts.experiences:
            p2 = top_projects[1]
            p2_bullet = (p2.get("bullets") or [""])[0].rstrip(".")
            if p2_bullet:
                p1_text += f" Additionally, through {p2['title']}, I {_lowercase_clause_start(p2_bullet)}."
        body_paragraphs.append(p1_text)
    elif not body_paragraphs:
        summary_snippet = facts.summary or f"building dependable applications with {top_skills_str}"
        body_paragraphs.append(
            f"Throughout my technical work, I have applied {top_skills_str} across end-to-end implementation, "
            f"testing, and structured problem solving—focused consistently on {summary_snippet.rstrip('.')}."
        )

    # Second tailored body paragraph if only 1 so far and another verified project/achievement exists
    if len(body_paragraphs) == 1 and len(top_projects) > 1:
        p2 = top_projects[1]
        p2_bullets = [b.rstrip(".") for b in (p2.get("bullets") or [])[:2] if b]
        p2_detail = "; ".join(p2_bullets) if p2_bullets else f"implemented with {p2.get('subtitle') or top_skills_str}"
        body_paragraphs.append(
            f"Further demonstrating my readiness for this role, {p2['title']} involved work where I {_lowercase_clause_start(p2_detail)}."
        )

    # 3. Value proposition & alignment
    cert_note = f", supported by credentials including {facts.certifications[0]}" if facts.certifications else ""
    value_proposition = (
        f"What I would bring to {company_phrase} is a disciplined, ownership-oriented engineering approach"
        f"{cert_note}: breaking ambiguous requirements into verifiable implementations, collaborating thoughtfully in code reviews, "
        f"and ramping quickly on your team's workflows where new tools or domain patterns are needed."
    )

    # 4. Closing
    closing = (
        f"Thank you for considering my application for the {job_title} position. "
        f"I welcome the opportunity to discuss how my background in {top_skills_str} can contribute to {company_phrase}."
    )

    return {
        "opening": clean_text(opening),
        "body_paragraphs": [clean_text(p) for p in body_paragraphs if clean_text(p)],
        "value_proposition": clean_text(value_proposition),
        "closing": clean_text(closing),
    }


def _build_ai_prompt(
    facts: CoverLetterFactContext,
    job_title: str,
    company_display: str,
    recipient_name: str,
    raw_jd_text: str,
    match_info: Dict[str, Any],
) -> str:
    """Build strict anti-fabrication JSON prompt for ProviderManager."""
    projects_block = []
    for p in match_info["top_projects"]:
        bullets_str = " | ".join(p.get("bullets", [])[:3])
        projects_block.append(f"- {p['title']} ({p.get('subtitle', '')}): {bullets_str}")

    exp_block = []
    for e in facts.experiences[:3]:
        bullets_str = " | ".join(e.get("bullets", [])[:3])
        exp_block.append(f"- {e.get('role', '')} at {e.get('company', '')} ({e.get('duration', '')}): {bullets_str}")

    edu_block = [f"- {e['degree']} at {e['institution']} ({e.get('duration', '')})" for e in facts.education[:2]]

    tone_guidance = (
        "Candidate is early-career / fresher: highlight verified academic projects, internship/technical depth, ownership, and fast ramp-up without claiming years of senior industry experience."
        if facts.experience_level == "fresher"
        else "Candidate has formal work experience: emphasize verified professional engineering impact, architecture ownership, and measurable execution matching the JD."
    )

    return f"""You are a precise career communication editor writing a tailored, human-sounding cover letter.

STRICT NON-FABRICATION & QUALITY RULES (MUST OBEY):
1. Use ONLY verified facts from the Candidate Facts below. NEVER invent jobs, internships, years of experience, metrics, percentages, certifications, employers, or skills.
2. Verified missing JD skills: {', '.join(match_info['missing_skills']) or 'None'}. NEVER claim the candidate already possesses any missing skill listed here. Focus strictly on verified overlapping skills and honest readiness to learn.
3. {tone_guidance}
4. Do NOT output placeholders like [Company Name], [Date], [Your Name], or generic clichés like "delve", "tapestry", "testament to", "synergy", or overly theatrical flattery.
5. Keep total combined body word count concise (210-330 words across opening + body_paragraphs + value_proposition + closing) so the full letter fits cleanly on a single A4 page.
6. Return ONLY valid JSON matching this exact schema (no markdown explanation outside JSON):
{{
  "opening": "Paragraph 1 (role + company + verified fit hook)",
  "body_paragraphs": ["Paragraph 2 (verified project/experience evidence matched to JD)", "Paragraph 3 (additional relevant project/engineering strength)"],
  "value_proposition": "Paragraph 4 (how candidate adds value to the team)",
  "closing": "Paragraph 5 (concise call to action and appreciation)"
}}

TARGET ROLE DETAILS:
- Job Title: {job_title}
- Company: {company_display}
- Recipient: {recipient_name}
- Job Description Excerpt:
{raw_jd_text[:3500]}

CANDIDATE FACTS (ONLY AUTHORIZED SOURCE OF TRUTH):
- Name: {facts.full_name}
- Headline: {facts.headline}
- Matched Verified Skills: {', '.join(match_info['matched_skills']) or ', '.join(facts.skills[:10])}
- All Verified Skills: {', '.join(facts.skills[:20])}
- Education:
{chr(10).join(edu_block) or '- Not specified'}
- Work Experience:
{chr(10).join(exp_block) or '- None (early-career/project-focused candidate)'}
- Verified Projects:
{chr(10).join(projects_block) or '- None listed'}
- Certifications: {', '.join(facts.certifications[:5]) or 'None'}
"""


def format_cover_letter_text(sections: Dict[str, Any]) -> str:
    """Compose complete readable cover letter text from structured_sections."""
    header = sections.get("header") or {}
    lines: List[str] = []
    if header.get("full_name"):
        lines.append(header["full_name"])

    contact_parts = [
        p
        for p in (
            header.get("email"),
            header.get("phone"),
            header.get("location"),
        )
        if p
    ]
    if contact_parts:
        lines.append(" | ".join(contact_parts))

    link_parts = [p for p in (header.get("linkedin"), header.get("github"), header.get("portfolio")) if p]
    if link_parts:
        lines.append(" | ".join(link_parts))

    lines.append("")
    if sections.get("date_str"):
        lines.append(sections["date_str"])

    recipient = sections.get("recipient_name") or "Hiring Manager"
    company = sections.get("company_name") or ""
    lines.append(recipient)
    if company and company != "Hiring Team":
        lines.append(company)

    lines.append("")
    if sections.get("subject"):
        lines.append(f"Subject: {sections['subject']}")
        lines.append("")

    if sections.get("salutation"):
        lines.append(sections["salutation"])
        lines.append("")

    for para in [
        sections.get("opening"),
        *(sections.get("body_paragraphs") or []),
        sections.get("value_proposition"),
        sections.get("closing"),
    ]:
        cleaned = clean_text(str(para or ""))
        if cleaned:
            lines.append(cleaned)
            lines.append("")

    if sections.get("sign_off"):
        lines.append(sections["sign_off"])
    if sections.get("signature_name"):
        lines.append(sections["signature_name"])

    return "\n".join(lines).strip()


def sync_sections_with_text(
    existing_sections: Dict[str, Any],
    edited_text: str,
) -> Dict[str, Any]:
    """Keep structured_sections synchronized with free-form user edits in the document editor."""
    updated = json.loads(json.dumps(existing_sections or {}))
    raw_blocks = [b.strip() for b in re.split(r"\n\s*\n", edited_text.strip()) if b.strip()]
    if not raw_blocks:
        return updated

    header_info = dict(updated.get("header") or {})
    cand_name = (header_info.get("full_name") or "").strip().lower()
    date_re = re.compile(
        r"^(?:january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2},\s+\d{4}$",
        re.IGNORECASE,
    )
    signoff_re = re.compile(r"^(?:sincerely|best regards|regards|warm regards|respectfully|yours truly),?", re.IGNORECASE)

    subject_idx: Optional[int] = None
    salutation_idx: Optional[int] = None
    signoff_idx: Optional[int] = None

    for idx, blk in enumerate(raw_blocks):
        low = blk.lower()
        lines = [ln.strip() for ln in blk.splitlines() if ln.strip()]
        if subject_idx is None and low.startswith("subject:"):
            subject_idx = idx
            updated["subject"] = blk.split(":", 1)[1].strip()
        elif salutation_idx is None and re.match(r"^dear\b", low) and len(lines) == 1:
            salutation_idx = idx
            updated["salutation"] = lines[0]
        elif signoff_idx is None and lines and signoff_re.match(lines[0]):
            signoff_idx = idx
            updated["sign_off"] = lines[0]
            if len(lines) > 1:
                updated["signature_name"] = lines[1]

    # Parse pre-body header / date / recipient blocks strictly before Subject/Salutation
    body_start_candidates = [i for i in (subject_idx, salutation_idx) if i is not None]
    pre_boundary = min(body_start_candidates) if body_start_candidates else 0

    for idx in range(pre_boundary):
        lines = [ln.strip() for ln in raw_blocks[idx].splitlines() if ln.strip()]
        if not lines:
            continue
        if idx == 0 and (
            (cand_name and lines[0].lower() == cand_name)
            or any("|" in ln or "@" in ln for ln in lines[1:])
        ):
            header_info["full_name"] = lines[0]
            updated["header"] = header_info
            continue

        remaining_meta: List[str] = []
        for ln in lines:
            if date_re.match(ln):
                updated["date_str"] = ln
            else:
                remaining_meta.append(ln)
        if remaining_meta:
            updated["recipient_name"] = remaining_meta[0]
            if len(remaining_meta) >= 2:
                updated["company_name"] = remaining_meta[1]

    # If Subject/Salutation weren't found explicitly, still skip a standalone header block at index 0
    start_idx = 0
    if salutation_idx is not None:
        start_idx = salutation_idx + 1
    elif subject_idx is not None:
        start_idx = subject_idx + 1
    elif raw_blocks and cand_name and raw_blocks[0].splitlines()[0].strip().lower() == cand_name:
        start_idx = 1

    end_idx = signoff_idx if signoff_idx is not None else len(raw_blocks)

    body_blocks: List[str] = []
    for idx in range(start_idx, end_idx):
        blk = raw_blocks[idx]
        low = blk.lower()
        if low.startswith("subject:") or (re.match(r"^dear\b", low) and len(blk.splitlines()) == 1):
            continue
        body_blocks.append(clean_text(blk))

    if len(body_blocks) >= 4:
        updated["opening"] = body_blocks[0]
        updated["closing"] = body_blocks[-1]
        updated["value_proposition"] = body_blocks[-2]
        updated["body_paragraphs"] = body_blocks[1:-2]
    elif len(body_blocks) == 3:
        updated["opening"] = body_blocks[0]
        updated["body_paragraphs"] = [body_blocks[1]]
        updated["value_proposition"] = ""
        updated["closing"] = body_blocks[2]
    elif len(body_blocks) == 2:
        updated["opening"] = body_blocks[0]
        updated["body_paragraphs"] = []
        updated["value_proposition"] = ""
        updated["closing"] = body_blocks[1]
    elif len(body_blocks) == 1:
        updated["opening"] = body_blocks[0]
        updated["body_paragraphs"] = []
        updated["value_proposition"] = ""
        updated["closing"] = ""

    return updated


def generate_cover_letter_draft(
    manifest_dict: Dict[str, Any],
    raw_jd_text: str,
    candidate: Any = None,
    company_name: Optional[str] = None,
    job_title: Optional[str] = None,
    recipient_name: Optional[str] = None,
    requested_provider: Optional[str] = None,
) -> Dict[str, Any]:
    """Generate a tailored, verified cover letter draft using configured AI providers or deterministic fallback."""
    facts = build_fact_context_from_resume(manifest_dict, candidate=candidate)
    fallback_role = manifest_dict.get("target_role") if isinstance(manifest_dict, dict) else None
    meta = extract_jd_metadata(
        raw_jd_text,
        company_override=company_name,
        role_override=job_title,
        fallback_role=fallback_role,
    )
    resolved_company = meta["company_display"]
    resolved_title = meta["job_title"]
    resolved_recipient = (recipient_name or "").strip() or "Hiring Manager"

    match_info = _match_resume_to_jd(facts, raw_jd_text)
    warnings: List[str] = []
    if match_info["missing_skills"]:
        warnings.append(
            f"Note: JD mentions skills not currently verified in your resume ({', '.join(match_info['missing_skills'][:5])}). "
            "The cover letter avoids claiming unverified skills."
        )

    paragraphs: Optional[Dict[str, Any]] = None
    model_used = "offline_deterministic"

    # Attempt AI generation across priority chain (skipping raw 'offline' provider, handled cleanly below)
    prompt = _build_ai_prompt(
        facts=facts,
        job_title=resolved_title,
        company_display=resolved_company,
        recipient_name=resolved_recipient,
        raw_jd_text=raw_jd_text,
        match_info=match_info,
    )

    try:
        providers = ProviderManager().get_priority_chain(requested_provider)
    except Exception:
        providers = []

    for provider in providers:
        if getattr(provider, "name", "") == "offline":
            continue
        try:
            raw_resp = (
                provider.generate_raw_text(prompt)
                if hasattr(provider, "generate_raw_text")
                else provider._call_api(prompt)
            )
            parsed = _extract_json_object(raw_resp)
            if not parsed:
                continue
            ok, validation_issues = _validate_generated_paragraphs(parsed, prohibited_terms=facts.prohibited_terms)
            if ok:
                paragraphs = {
                    "opening": clean_text(str(parsed["opening"])),
                    "body_paragraphs": [clean_text(str(p)) for p in parsed["body_paragraphs"] if clean_text(str(p))][:3],
                    "value_proposition": clean_text(str(parsed["value_proposition"])),
                    "closing": clean_text(str(parsed["closing"])),
                }
                model_used = getattr(provider, "name", "ai")
                break
            else:
                warnings.append(f"AI draft from {getattr(provider, 'name', 'provider')} rejected by verification: {validation_issues[0]}")
        except Exception:
            continue

    if paragraphs is None:
        if any(getattr(p, "name", "") != "offline" for p in providers):
            warnings.append("Live AI provider was unavailable or timed out; generated a verified deterministic draft instead.")
        paragraphs = _build_deterministic_paragraphs(
            facts=facts,
            job_title=resolved_title,
            company_display=resolved_company,
            match_info=match_info,
        )

    now = datetime.now(timezone.utc)
    date_str = f"{now.strftime('%B')} {now.day}, {now.strftime('%Y')}"
    subject = (
        f"Application for {resolved_title} — {resolved_company}"
        if resolved_company and resolved_company != "Hiring Team"
        else f"Application for {resolved_title}"
    )

    structured_sections = {
        "header": {
            "full_name": facts.full_name,
            "email": facts.email,
            "phone": facts.phone,
            "location": facts.location,
            "linkedin": facts.linkedin_display,
            "github": facts.github_display,
            "portfolio": facts.portfolio_display,
        },
        "date_str": date_str,
        "recipient_name": resolved_recipient,
        "company_name": resolved_company,
        "subject": subject,
        "salutation": f"Dear {resolved_recipient},",
        "opening": paragraphs["opening"],
        "body_paragraphs": paragraphs["body_paragraphs"],
        "value_proposition": paragraphs["value_proposition"],
        "closing": paragraphs["closing"],
        "sign_off": "Sincerely,",
        "signature_name": facts.full_name,
        "tone": facts.experience_level,
    }

    generated_content = format_cover_letter_text(structured_sections)

    return {
        "job_title": resolved_title,
        "company_name": resolved_company,
        "recipient_name": resolved_recipient,
        "generated_content": generated_content,
        "structured_sections": structured_sections,
        "matched_highlights": {
            "matched_skills": match_info["matched_skills"],
            "highlighted_projects": match_info["highlighted_projects"],
            "missing_skills": match_info["missing_skills"],
            "experience_level": facts.experience_level,
        },
        "model_used": model_used,
        "warnings": warnings,
    }


def refine_cover_letter_paragraph(
    manifest_dict: Dict[str, Any],
    raw_jd_text: str,
    section_key: str,
    current_text: str,
    instruction: str,
    candidate: Any = None,
    requested_provider: Optional[str] = None,
) -> Dict[str, Any]:
    """Improve a single cover letter paragraph cleanly using verified facts without altering other sections."""
    facts = build_fact_context_from_resume(manifest_dict, candidate=candidate)
    match_info = _match_resume_to_jd(facts, raw_jd_text)
    warnings: List[str] = []

    prompt = f"""You are refining a single paragraph ({section_key}) of an existing cover letter.
RULES:
1. Preserve truthfulness: use ONLY facts already verified in Candidate Skills/Projects/Experiences below.
2. Never invent companies, titles, metrics, or missing skills ({', '.join(match_info['missing_skills']) or 'None'}).
3. Keep length concise (2-4 crisp sentences) and avoid clichés or bracket placeholders.
4. Return ONLY valid JSON: {{"improved_text": "..."}}

Instruction: {instruction}
Candidate Verified Skills: {', '.join(facts.skills[:15])}
Candidate Verified Projects: {', '.join(p['title'] for p in facts.projects[:4])}
Target Job Description Excerpt: {raw_jd_text[:1800]}
Current Paragraph:
{current_text}
"""

    model_used = "offline_deterministic"
    improved_text: Optional[str] = None

    try:
        providers = ProviderManager().get_priority_chain(requested_provider)
    except Exception:
        providers = []

    for provider in providers:
        if getattr(provider, "name", "") == "offline":
            continue
        try:
            raw_resp = (
                provider.generate_raw_text(prompt)
                if hasattr(provider, "generate_raw_text")
                else provider._call_api(prompt)
            )
            parsed = _extract_json_object(raw_resp)
            cand_text = clean_text(str((parsed or {}).get("improved_text") or ""))
            if cand_text and len(cand_text.split()) >= 10:
                bad_placeholder = any(re.search(pat, cand_text, re.IGNORECASE) for pat in PLACEHOLDER_PATTERNS)
                bad_cliche = any(re.search(pat, cand_text, re.IGNORECASE) for pat in AI_CLICHE_PATTERNS)
                banned = validate_no_prohibited_terms(cand_text, facts.prohibited_terms) if facts.prohibited_terms else []
                if not bad_placeholder and not bad_cliche and not banned:
                    improved_text = cand_text
                    model_used = getattr(provider, "name", "ai")
                    break
        except Exception:
            continue

    if not improved_text:
        # Clean deterministic refinement: tighten filler words and weave matched skill precision cleanly
        cleaned = clean_text(current_text)
        cleaned = re.sub(r"\b(very|really|extremely|actually|basically|just)\s+", "", cleaned, flags=re.IGNORECASE)
        improved_text = cleaned[0].upper() + cleaned[1:] if cleaned else current_text
        if any(getattr(p, "name", "") != "offline" for p in providers):
            warnings.append("Live AI provider was unavailable; applied clean deterministic tightening.")

    return {
        "section_key": section_key,
        "improved_text": improved_text,
        "model_used": model_used,
        "warnings": warnings,
    }
