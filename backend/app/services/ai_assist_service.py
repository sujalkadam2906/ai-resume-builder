"""Contextual AI Resume Writing Assistant with strict factuality & non-fabrication guarantees."""

import json
import logging
import re
from typing import Any, Dict, List, Optional

from src.resume_builder.ai.provider_manager import ProviderManager

logger = logging.getLogger("resume_builder.services.ai_assist")

WEAK_VERB_UPGRADES = {
    "worked on": "Engineered",
    "helped with": "Collaborated to deliver",
    "did": "Executed",
    "made": "Architected",
    "created": "Developed",
    "built": "Engineered",
    "handled": "Managed",
    "used": "Leveraged",
    "responsible for": "Led implementation of",
}


class AIAssistService:
    """Provides previewable writing suggestions without silently replacing user content or fabricating facts."""

    @staticmethod
    def generate_suggestion(
        action: str,
        current_text: str,
        context_role: Optional[str] = None,
        context_skills: Optional[List[str]] = None,
        jd_keywords: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        clean = (current_text or "").strip()
        if not clean:
            return {
                "original_text": "",
                "suggestion": "",
                "alternatives": [],
                "factual_warning": "Enter existing factual bullet points or summary notes first so AI can refine without inventing facts.",
                "analysis_mode": "empty_input",
            }

        # Try configured AI provider first
        ai_res = AIAssistService._call_provider(
            action=action,
            current_text=clean,
            context_role=context_role,
            context_skills=context_skills or [],
            jd_keywords=jd_keywords or [],
        )
        if ai_res:
            return ai_res

        # Deterministic local fallback
        improved = clean
        low = clean.lower()
        for weak, strong in WEAK_VERB_UPGRADES.items():
            if low.startswith(weak + " "):
                improved = strong + clean[len(weak):]
                break

        alternatives = []
        if action in ("rewrite_bullet", "suggest_action_verbs", "tailor_to_jd"):
            for verb in ("Architected", "Implemented", "Optimized"):
                body = improved[0].lower() + improved[1:] if len(improved) > 1 and improved.split()[0].lower() in ("engineered", "developed", "built") else improved
                if verb.lower() not in improved.lower():
                    alternatives.append(f"{verb} workflow: {body}".rstrip(".") + ".")
        else:
            # Summary refinement
            if not improved.endswith("."):
                improved += "."
            alternatives = [improved]

        return {
            "original_text": clean,
            "suggestion": improved,
            "alternatives": alternatives[:3],
            "factual_warning": "Generated locally preserving your original facts. Review before applying.",
            "analysis_mode": "deterministic_local",
        }

    @staticmethod
    def _call_provider(
        action: str,
        current_text: str,
        context_role: Optional[str],
        context_skills: List[str],
        jd_keywords: List[str],
    ) -> Optional[Dict[str, Any]]:
        try:
            pm = ProviderManager()
            chain = pm.get_priority_chain()
            prompt = f"""You are a precise technical resume editor performing action '{action}'.

MANDATORY TRUTHFULNESS RULES:
1. Preserve 100% factual accuracy from the user's original text.
2. NEVER invent numbers, percentages, user counts, latencies, companies, or skills not present in the original text or verified skills list.
3. Improve clarity, conciseness, and action verb strength.

Target Role Context: {context_role or 'Software Engineer'}
Verified Candidate Skills Allowed: {', '.join(context_skills[:20])}
Target JD Keywords (only emphasize if supported by original text): {', '.join(jd_keywords[:15])}
Original Text:
{current_text}

Return ONLY valid JSON:
{{
  "suggestion": "primary improved text",
  "alternatives": ["option 1", "option 2"],
  "factual_warning": "brief reminder of anything user should verify"
}}"""

            for provider in chain:
                if provider.name == "offline" or not provider.is_configured():
                    continue
                raw = None
                if hasattr(provider, "generate_raw_text"):
                    raw = provider.generate_raw_text(prompt)
                elif hasattr(provider, "_call_api"):
                    raw = provider._call_api(prompt)
                if raw:
                    m = re.search(r"\{.*\}", raw, flags=re.DOTALL)
                    if m:
                        parsed = json.loads(m.group(0))
                        if isinstance(parsed, dict) and parsed.get("suggestion"):
                            return {
                                "original_text": current_text,
                                "suggestion": str(parsed["suggestion"]).strip(),
                                "alternatives": [str(a).strip() for a in (parsed.get("alternatives") or []) if str(a).strip()][:3],
                                "factual_warning": str(parsed.get("factual_warning") or "Verify suggested phrasing preserves your exact experience before applying."),
                                "analysis_mode": f"ai_{provider.name}",
                            }
        except Exception as exc:
            logger.debug(f"AI assist fell back to local verb/clarity refiner: {exc}")
        return None
