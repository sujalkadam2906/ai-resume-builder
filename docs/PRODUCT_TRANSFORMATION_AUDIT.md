# FormaCV — Product Transformation Technical Audit

**Audit Date:** December 2, 2026  
**Auditor Role:** Principal Software Engineer, Full-Stack Architect, Product Designer, Security Engineer  
**Scope:** End-to-end codebase, database, AI pipelines, UX/UI, rendering parity, tests, and deployment readiness.

---

## 1. Existing Architecture Summary

FormaCV is currently structured as a 3-layer full-stack SaaS application:
- **Frontend (`frontend/`)**: React 18.3.1, TypeScript 5.2, Vite 5.4, Tailwind CSS 3.4, TanStack React Query v5, React Router v6, Supabase JS client.
- **Backend API (`backend/app/`)**: FastAPI 0.111+, SQLAlchemy 2.0, Alembic migrations, Supabase Asymmetric JWT auth (`RS256`/`ES256`/`EdDSA` via JWKS) + DB `auth.users.email_confirmed_at` enforcement, sliding-window in-memory rate limiter, OWASP `SecurityHeadersMiddleware`.
- **Core Resume Engine (`src/resume_builder/`)**: Multi-provider LLM manager (Gemini, Groq, Cohere, OpenRouter, Cloudflare + Offline Python engine), deterministic JD analyzer (`jd_analysis/`), project relevance scorer (`project_selection/`), A4 single-page budgeting ReportLab PDF renderer (`renderers/pdf_renderer.py`), `python-docx` DOCX renderer (`renderers/docx_renderer.py`), deterministic 100-point ATS scorer (`ats/scorer.py`).
- **Database**: PostgreSQL 16 with **13 domain tables** + `alembic_version`, UUID PKs, cascading FKs, and PostgreSQL Row-Level Security (RLS) isolating rows by `user_id`.

---

## 2. Baseline Verification & Environment Findings

| Check | Command | Result | Observation |
| :--- | :--- | :--- | :--- |
| Backend & Engine Pytest (default env) | `python -m pytest` | Collection Error (`tests/test_hyperlink_exports.py`) | Global Python editable install points to sibling folder `ai-powerd-resume-builder - prototype` instead of current repo `src/`. |
| Backend & Engine Pytest (`PYTHONPATH=src`) | `$env:PYTHONPATH="src"; python -m pytest tests backend/tests` | **161 passed, 2 failed** (163 collected, 33.33s) | Failures in `tests/test_jd_analysis.py` (`test_canonical_synonyms`, `test_extract_keywords`): tests assert `'React 18'`, while `keywords.py` intentionally canonicalizes `'react'` / `'react.js'` to `'React'`. |
| Frontend Build & Typecheck | `npm run build` (`tsc -b && vite build`) | **Passed** (0 TS errors, 39.27s) | Single bundle chunk is `714.24 kB` (>500 kB Vite threshold; lacks code-splitting). |

---

## 3. Major Functional Problems & Verified Root Causes

### Problem 1: GitHub Integration Repeatedly Uses Old Static Projects
- **Symptom**: Users only see static, old database projects; newly created or updated GitHub repos are never discovered.
- **Root Causes**:
  1. **Zero GitHub API Integration**: No OAuth flow, encrypted token storage, repository sync engine, or GitHub UI exists in `backend/` or `frontend/`. Projects exist solely as manual CRUD entries in PostgreSQL `projects`.
  2. **Hardcoded Personal Safeguards**:
     - `src/resume_builder/project_selection/selector.py` defaults to `fixed_project_id="bearing_fault_diagnosis"`, `fixed_position=2`, and `has_fixed = True` when `selection_config is None`.
     - `frontend/src/pages/ResumeBuilderPage.tsx` checks `const isSujal = activeProfileSlug === "sujal";`, and `ResumeEditorForm.tsx` renders hardcoded `"Slot #2 Bearing Fault Protected"` badges.
  3. **No Incremental Sync or Provenance Separation**: There is no schema separating raw discovered GitHub repo snapshots (`github_repositories`) from user-approved resume projects (`projects`), so user edits and sync metadata cannot coexist safely.

### Problem 2: No "Import Existing Resume" Workflow
- **Symptom**: New users must manually copy-paste every degree, skill, job, and project into `ProfilesPage.tsx`.
- **Root Causes**:
  1. `src/resume_builder/extraction/pdf_extractor.py` and `docx_extractor.py` exist only for local CLI discovery (`find_resume_files` looking for `Sujal_Kadam_Resume` filenames).
  2. No multipart upload API endpoint, prompt-injection sanitization, structured AI field mapper with confidence scores, or interactive conflict-resolution UI exists.

### Problem 3: Cluttered, Incomplete & Unreliable Resume Editing Workflow
- **Symptom**: The editing page (`ResumeBuilderPage.tsx` + `ResumeEditorForm.tsx`) feels cramped, confusing, and error-prone.
- **Root Causes**:
  1. **Monolithic UI Coupling**: `ResumeBuilderPage.tsx` (896 lines) combines a 4-step wizard and a complex 2-pane editor in one component.
  2. **No Autosave or Undo/Redo**: Users must click "Save Draft" manually; edits risk loss on accidental navigation.
  3. **Incomplete Section Editing**:
     - Experience items (`manifest.leadership`) only expose `role`, `organization`, and `duration` in `ResumeEditorForm.tsx`—**bullets cannot even be edited** in the builder!
     - `Credentials` tab only allows editing `certifications` as a raw comma-separated string, omitting `achievements` and `professional_development`.
     - No section reordering, no add/remove section controls, no contextual AI rewrite/improve controls.
  4. **Native Browser Dialogs**: Extensive use of `alert()` and `confirm()` across `ResumeBuilderPage.tsx`, `ResumeEditorForm.tsx`, `ProfilesPage.tsx`, `ResumesPage.tsx`, and `AtsAnalysisPage.tsx`.
  5. **Missing Resume Lifecycle Actions**: No `DELETE /resumes/{id}` or `POST /resumes/{id}/duplicate` endpoints exist in `backend/app/api/v1/endpoints/resumes.py`.

### Problem 4: Inconsistent Application Design System & Single-Template Preview Mismatch
- **Symptom**: UI feels like an AI prototype; resume themes are limited to one rigid style; browser preview does not match PDF/DOCX output.
- **Root Causes**:
  1. **Design Token Fragmentation**: `index.css` mixes Tailwind tokens (`bg-surface`, `text-text-primary`) with hardcoded hex overrides (`bg-[#17263C]`, `text-[#B79A65]`, `bg-brand-primary`) and no shared `components/ui/` primitives.
  2. **Single Hardcoded Resume Theme**: `design_system.py` hardcodes Deep Teal `#174A45` + Warm Copper `#C47A42` + Times New Roman + 1.5pt rectangular page border. Neither `Resume` DB model nor `ResumeContentManifest` stores `template_id` or theme customization (`accent_color`, `font_family`).
  3. **Preview vs Export Divergence**: `ResumePreview.tsx` renders sans-serif with Tailwind slate borders and no outer frame, while `pdf_renderer.py` and `docx_renderer.py` render Times New Roman with an outer 1.5pt teal frame and mint-shaded section headers.

---

## 4. Security Risks & Guardrails

1. **OAuth Token Protection (Critical for Phase 2)**:
   - GitHub OAuth access tokens MUST be encrypted at rest server-side (Fernet / AES-256 derived from `GITHUB_TOKEN_ENCRYPTION_KEY` / server secret) and NEVER returned in API responses, logs, or frontend bundles.
   - OAuth `state` parameter must be cryptographically signed and bound to the authenticated user UUID (CSRF protection).
   - Private repository content MUST NEVER be sent to external AI providers unless the user explicitly enables private-repo AI analysis.
2. **Untrusted Document Uploads (Critical for Phase 3)**:
   - Resume uploads must validate magic bytes (`%PDF-`, `PK\x03\x04` for DOCX), enforce strict size limits (e.g., 5 MB max), extract text safely in memory/ephemeral temp files with guaranteed cleanup (`finally` unlink), strip/ignore prompt injection patterns (`ignore previous instructions`, system-role spoofing), and delimit document text inside `<UNTRUSTED_RESUME_DOCUMENT>` tags.
3. **Multi-Tenant RLS Enforcement**:
   - Every new table (`github_connections`, `github_repositories`, `resume_imports`) must have `user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE`, SQLAlchemy filtering by `current_user.user_uuid`, and PostgreSQL RLS policies via Alembic migration.
4. **Prohibited Term Hardcoding**:
   - `pdf_renderer.py:182` rejects `"mechanical"` globally on all PDFs even for users who genuinely have Mechanical Engineering degrees! This check should apply ONLY when configured in `profile.config_rules["prohibited_terms"]`, not globally for all tenants.

---

## 5. Recommended Implementation Sequence & Dependencies

1. **Phase 1 — Architecture & Data Model**:
   - Design & migrate DB schema (`alembic/versions/9b2d4e6f8a1c_add_github_imports_and_templates.py`):
     - `github_connections` (encrypted token, GitHub user metadata, scope, sync status)
     - `github_repositories` (discovered repo snapshots, relevance scores, AI summary, import status, synced commit SHA/pushed_at)
     - `resume_imports` (temporary review state, confidence annotations, conflict resolution status — stores parsed JSON temporarily, cleans up file immediately)
     - Add `template_id` and `theme_config` columns to `resumes` (plus `ResumeContentManifest` optional metadata with backward compatibility)
   - Fix `tests/test_jd_analysis.py` `'React'` vs `'React 18'` test drift cleanly and fix `pdf_renderer.py` per-profile prohibited term scoping.
2. **Phase 2 — Intelligent GitHub Project Discovery**:
   - Backend GitHub OAuth 2.0 + GitHub REST/GraphQL client (`httpx`), encrypted token vault, paginated discovery, multi-signal relevance scoring engine, non-fabricating AI repo summarization, incremental sync engine (ETag / `pushed_at` / `sha` / preserving user-edited `projects`).
   - Dedicated `/github` discovery dashboard with Connect/Disconnect, Private Repo opt-in, Target Role matching, Review/Approve/Edit/Import/Ignore/Update workflow.
3. **Phase 3 — Import Existing Resume (PDF/DOCX)**:
   - Secure upload validator, pypdf/pdfplumber/python-docx extractor, prompt-injection-hardened structured parser, confidence & evidence annotation, side-by-side Merge vs Replace review & conflict resolution UI (`/import` + integrated into Profiles/Onboarding).
4. **Phase 4 — Resume Editor Redesign**:
   - Modular 3-column responsive studio workspace: Top Action Bar (Title, Save status, Undo/Redo, Template switcher trigger, Preview toggle, Approve/Export), Left Section Navigator (with completion badges & drag/reorder controls), Focused Section Form (full support for Experience bullets, Achievements, Prof Dev, Skills, Projects, Certifications, Header), Live Synchronized A4 Preview, Debounced Autosave + Failure Recovery + Contextual AI Rewrite Assist (preview diff before applying).
   - Add `DELETE /resumes/{id}` and `POST /resumes/{id}/duplicate` APIs.
5. **Phase 5 — Premium Dark Design System**:
   - Refined Obsidian/Charcoal + Midnight Slate surfaces with crisp Indigo/Violet-Blue (`#6366F1` / `#4F46E5`) & subtle Emerald/Amber semantic accents.
   - Shared UI primitives (`frontend/src/components/ui/`: `Button`, `Card`, `Badge`, `Input`, `Modal`, `ToastProvider`, `ConfirmDialog`, `EmptyState`, `Skeleton`).
   - Eliminate all `alert()` / `confirm()` calls across the entire app; ensure light & dark consistency (defaulting to premium Dark mode while supporting crisp Light mode), keyboard accessibility, and code-splitting.
6. **Phase 6 — Curated Resume Templates (Preview + PDF + DOCX Parity)**:
   - Create **6 genuinely distinct, publication-grade templates**:
     1. `modern_professional` (Clean Midnight Navy & Slate Sans/Serif hybrid)
     2. `minimal_ats` (Strict ATS Single-Column Classic Black & White)
     3. `executive` (Editorial Serif with Subtle Rule & Gold/Slate accent)
     4. `technical_engineer` (Crisp Monospace-accented Developer layout)
     5. `classic_corporate` (Refined Deep Teal & Warm Copper legacy/bordered upgrade)
     6. `academic_graduate` (Education-forward, research & coursework structured layout)
   - Implement shared template definitions powering **HTML/React Preview**, **ReportLab PDF Renderer**, and **python-docx DOCX Renderer** with content preservation on switch and color/font customization.
7. **Phase 7 & 8 — End-to-End Integration, Security & Test Suite, Visual QA, Production Readiness**:
   - Comprehensive backend pytest suites (GitHub sync/pagination/incremental/security, Resume Import validation/injection/merge, Templates PDF/DOCX rendering, Resume Delete/Duplicate).
   - Frontend build, runtime smoke check, Playwright/browser visual QA across Desktop, Tablet, and Mobile viewports.
   - Deployment readiness documentation (`DEPLOYMENT_READINESS.md` & env var checklist).
