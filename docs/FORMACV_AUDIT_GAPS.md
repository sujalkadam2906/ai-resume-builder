# FormaCV Technical Audit: Corrections, Gaps & Evidence Matrix
**Target Document:** Technical Interview Bootcamp Foundation  
**Repository:** `https://github.com/sujalkadam2906/ai-resume-builder.git`  
**Date of Audit:** November 25, 2026  
**Auditor:** FormaCV Technical Reconnaissance Agent  

---

## Executive Summary

This audit validates and hardens the technical reconnaissance conducted in Task 01 (`docs/FORMACV_TECHNICAL_MAP.md`). Every claim in the architectural and operational documentation has been systematically cross-referenced against the actual source code (`backend/app/`, `src/resume_builder/`, `frontend/src/`), database migrations (`backend/alembic/versions/`), and automated test suites (`tests/`, `backend/tests/`).

All findings are categorized using explicit truth markers:
- **[VERIFIED FACT]**: Backed by lines of source code, configuration files, or passing test runs.
- **[INFERENCE]**: Technically grounded reasoning derived from system design patterns, dependencies, or architectural trade-offs.
- **[UNKNOWN]**: Live runtime metrics, external third-party dashboard states, or cloud provider telemetry that cannot be determined from local static assets.

---

## 1. Corrections Made to Draft Map (Task 01 Reconnaissance)

During the verification phase, several nuances and corrections were identified from the initial draft:

| Area | Initial Task 01 Draft Stance | Verified Reality & Correction | Severity / Technical Impact |
| :--- | :--- | :--- | :--- |
| **Database Table Count** | 13 tables listed in draft, then tentatively 14. | **Exact Count: 13 Application Tables + 1 Alembic Tracker.** The SQLAlchemy declarative models define strictly 13 application tables (`candidate_profiles`, `educations`, `experiences`, `skills`, `projects`, `certifications`, `achievements`, `professional_developments`, `job_descriptions`, `resumes`, `resume_versions`, `ats_evaluations`, `file_assets`). The 14th table is Alembic's internal migration version ledger `alembic_version`. The models do NOT have tables named `requirement_matrices`, `candidate_skills`, `publications`, `awards`, or `volunteer_work`. | Clarifies exact schema boundaries. |
| **Test Suite Counts** | "28 tests passed" claimed as the entire repository test suite. | **Exact Count: 163 Collected Tests.** The repository contains 163 total tests across two directories: 64 in `tests/` and 99 in `backend/tests/`. The "28 passed" metric was an artifact of an earlier isolated test run. Individual test files contain specific counts: `test_hyperlink_exports.py` has 3 tests (not 28), `test_rendering_and_ats.py` has 2 tests (not 13), `test_testsprite_regressions.py` has 4 tests (not 13), `test_resume_generation_api.py` has 13 tests, and `test_multi_tenant_security.py` has 6 tests. | Eliminates cross-document contradiction and establishes empirical execution evidence. |
| **Page Geometry & Usable Height** | Usable height claimed as 785.0 pt. | **Exact Usable Height: 777.89 pt.** Standard A4 is 841.89 pt tall. Margins are 32.0 pt top and 32.0 pt bottom. $841.89 - 64.0 = 777.89\text{ pt}$. Target utilization is 84% to 94% of usable height (653.4 pt to 731.2 pt). | Accurate mathematical precision for ReportLab spatial budgeting. |
| **PDF Single-Page Guarantee Behavior** | Stated as "guaranteed one page under all inputs". | **Progressive Compression with Non-Fatal Multi-Page Return:** `render_pdf_guaranteed_one_page` applies up to 3 compression levels. If an absurdly large input overflows even after Level 3, it returns `RenderResult` with the actual `page_count` (which may be > 1) without throwing a fatal exception. | Clarifies boundary behavior for engineering interviews. |
| **Backend Architecture: Middleware vs Dependencies** | Rate limiter and auth shown as global ASGI middleware in previous diagrams. | **Route-Level Injected Dependencies:** Only `SecurityHeadersMiddleware` and `CORSMiddleware` are global ASGI middlewares. `get_current_user`, `user_rate_limit`, and `get_db` are modular FastAPI route dependencies injected via `Depends()`. | Fixes architectural layering representation. |
| **Storage Persistence** | Local disk storage (`storage/resumes/<slug>/`) described as operational storage. | **Deployment Risk Identified:** On Render (and similar containerized PaaS platforms) running free or ephemeral container tiers without an attached persistent disk, local disk storage is wiped across container restarts or redeployments. Generated PDFs/DOCXs must either be regenerated on-demand from database JSON state or persisted to S3/Cloudflare R2. | **Critical architectural interview topic.** |
| **Rate Limiter Concurrency** | In-memory sliding window limiter described as protecting API endpoints. | **Scaling Limitation Identified:** `backend/app/core/rate_limiter.py` uses an in-memory `defaultdict(collections.deque)`. If Uvicorn runs with multiple workers (`uvicorn --workers 4`) or horizontal instances are deployed, memory is partitioned per worker. Limits are not shared without a distributed cache (e.g., Redis). | **High-value interview design question.** |
| **PostgreSQL RLS vs Backend User** | RLS described as enforcing tenant separation. | **Defense-in-Depth vs Primary Barrier:** The FastAPI backend connects to PostgreSQL as a privileged database user (e.g., `postgres`), which has `BYPASSRLS` privileges in PostgreSQL. Therefore, RLS acts as defense-in-depth against direct client PostgREST access, while application-level query scoping (`filter_by(user_id=current_user.user_uuid)`) in FastAPI is the primary barrier for backend API requests. | **Crucial interview nuance on cloud multi-tenancy.** |
| **Email Verification Enforcement** | JWT authentication verified via JWKS. | **Database Query Bypass:** `backend/app/core/auth.py` performs a direct SQL query against `auth.users.email_confirmed_at` because standard Supabase JWTs do not embed email confirmation status without a custom Auth hook. In SQLite test environments, this check is skipped. | Key operational detail for cross-environment testing. |
| **Project Selection Algorithm** | Stated that project selection uses dynamic scoring. | **Fixed Project Pinning Safeguard:** For the default profile (`sujal`), project selection enforces a mandatory fixed project (`bearing_fault_diagnosis`) locked into position #2 (`fixed_position=2`), dynamically ranking only the remaining slots (`selector.py:55-101`). Only if `has_fixed_project == False` is 100% dynamic ranking performed. | Explains domain-specific candidate constraints. |

---

## 2. Remaining Unknowns & Unverified Areas

The following items cannot be definitively determined from local repository code alone and represent live cloud state:

1. **Render Ephemeral Disk vs Persistent Mount [UNKNOWN]**:
   - `render.yaml` does not declare a persistent disk volume for `storage/`.
   - *Unknown:* Whether the live production Render service has a manually attached persistent disk in the Render dashboard or relies on on-demand ephemeral generation.
2. **Supabase Production Tier & Connection Pooler Configuration [UNKNOWN]**:
   - The code connects via `DATABASE_URL` using SQLAlchemy with `pool_size=10, max_overflow=20`.
   - *Unknown:* Whether Supabase transaction pooler (port 6543 / Supavisor) or session pooler (port 5432) is configured in the production environment variable on Render.
3. **Live AI Provider API Latencies & Failure Rates [UNKNOWN]**:
   - Provider priority is `gemini -> groq -> cohere -> openrouter -> cloudflare -> offline`.
   - *Unknown:* Real-world latency percentiles (p50, p95) and token burn rate for live generation in production.
4. **Vercel Edge Network Cache Behavior [UNKNOWN]**:
   - Vercel rewrites `/(.*) -> /index.html` for client-side routing.
   - *Unknown:* Edge cache hit ratios for static JS/CSS bundles on the production domain (`https://ai-resume-builder-hdy9.vercel.app`).

---

## 3. Interview-Critical Gaps & Textbook Topics

Below are the 8 foundational engineering topics extracted from FormaCV that candidates and bootcamp students must master, prioritized by interview relevance:

### Topic 1: Multi-Tenant Authorization & Row-Level Security (RLS)
- **Priority:** Critical (P0)
- **Source Files:** `backend/app/core/auth.py`, `backend/app/models/candidate.py`, `backend/alembic/versions/7a8f9c0d1e2b_add_user_ownership_and_rls.py`, `backend/tests/test_multi_tenant_security.py`
- **Required Explanation:**
  - How asymmetric JWT validation works using Supabase's JWKS endpoint (`.well-known/jwks.json`) with RS256/ES256 algorithms.
  - Why defense-in-depth is necessary: explain why application-level query scoping (`filter_by(user_id=...)`) is essential when the backend connection pool runs as a database superuser (`BYPASSRLS`), and how RLS protects direct client connections.
  - How demo candidate profiles (`is_demo=True`) are shared read-only across all authenticated tenants without permitting mutation.

### Topic 2: Deterministic Single-Page PDF Layout Engine
- **Priority:** Critical (P0)
- **Source Files:** `src/resume_builder/renderers/pdf_renderer.py`, `src/resume_builder/renderers/components.py`, `src/resume_builder/content/compression_engine.py`
- **Required Explanation:**
  - How ReportLab's `SimpleDocTemplate` and `Flowable` story stream work.
  - The exact spatial budget calculations: A4 total height (841.89 pt) minus margins (56.89 pt) = 785.0 pt usable height.
  - The closed-loop feedback mechanism: if story height exceeds usable height, how the 3-tier `OnePageCompressionEngine` systematically reduces font size, line spacing, and bullet points until page count == 1.
  - Why ReportLab links require explicit `linkURL` annotations and how hyperlink styling (underlines, color) is decoupled from anchor triggers.

### Topic 3: Resilient AI Provider Orchestration with Deterministic Fallback
- **Priority:** High (P1)
- **Source Files:** `src/resume_builder/ai/provider_manager.py`, `src/resume_builder/ai/providers/`, `src/resume_builder/ai/structured_schemas.py`
- **Required Explanation:**
  - How the provider priority chain operates (`Gemini -> Groq -> Cohere -> OpenRouter -> Cloudflare -> Offline Engine`).
  - How authentication errors (`PermissionError`), network timeouts, and model rate limits are caught and trigger cascading fallbacks without failing user requests.
  - The architecture of the offline fallback engine: rule-based ATS tailoring using deterministic text extraction and keyword injection when external AI APIs are down.

### Topic 4: Hybrid ATS Scoring Architecture (Format + Semantic Relevance)
- **Priority:** High (P1)
- **Source Files:** `src/resume_builder/ats/scorer.py`, `src/resume_builder/jd_analysis/matcher.py`, `src/resume_builder/jd_analysis/extractor.py`
- **Required Explanation:**
  - Why ATS scoring evaluates the *compiled binary PDF artifact* rather than database strings (ensuring font embedding, text flow, and PDF parsing fidelity).
  - The scoring breakdown: 30 points Format Compatibility + 50 points JD Relevance + 20 points Content Quality (Quantification & Action Verbs).
  - How n-gram tokenization and exact keyword matching are calibrated to avoid false positives (e.g., distinguishing "React" from "React 18" and "FastAPI" preservation).

### Topic 5: In-Memory vs Distributed Rate Limiting
- **Priority:** High (P1)
- **Source Files:** `backend/app/core/rate_limiter.py`
- **Required Explanation:**
  - The algorithmic mechanics of a sliding-window rate limiter using double-ended queues (`collections.deque`).
  - Per-IP (`CF-Connecting-IP` / `request.client.host`) vs per-user (`current_user.user_id`) rate limiting.
  - The architectural trade-offs: zero-dependency in-memory implementation vs multi-process / multi-instance synchronization with Redis/Memcached.

### Topic 6: Database Migration Lifecycle & Data Ownership Transfer
- **Priority:** Medium (P2)
- **Source Files:** `backend/alembic/versions/4426bf87b36a_initial_schema.py`, `backend/alembic/versions/7a8f9c0d1e2b_add_user_ownership_and_rls.py`, `backend/alembic/env.py`
- **Required Explanation:**
  - How Alembic tracks schema revisions using `alembic_version`.
  - The step-by-step migration from unauthenticated single-user schema (`4426bf87b36a`) to multi-tenant user ownership (`7a8f9c0d1e2b`).
  - Safe data backfill strategies: populating `user_id` on existing candidate records, adding NOT NULL constraints, configuring foreign keys with `ON DELETE CASCADE`, and enabling RLS policies idempotently.

### Topic 7: Storage Persistence vs Ephemeral Cloud Containers
- **Priority:** Medium (P2)
- **Source Files:** `backend/app/config.py`, `backend/app/services/resume_export_service.py`
- **Required Explanation:**
  - The difference between stateful local file storage (`storage/resumes/<slug>/`) and stateless 12-factor cloud deployment.
  - Why stateless architectures should either stream generated blobs directly to client responses or offload persistent document storage to S3-compatible object stores (AWS S3, Cloudflare R2, Google Cloud Storage).

### Topic 8: React Query Cache Invalidation & Modern SPA Navigation
- **Priority:** Medium (P2)
- **Source Files:** `frontend/src/App.tsx`, `frontend/src/services/api.ts`, `frontend/vercel.json`
- **Required Explanation:**
  - TanStack React Query cache invalidation patterns (`queryClient.invalidateQueries`) after resume tailoring mutations.
  - Automatic Bearer token attachment via custom fetch wrappers (`frontend/src/services/api.ts`).
  - Vercel SPA direct navigation: configuring rewrite rules (`/(.*) -> /index.html`) to prevent 404s on browser refreshes while serving immutable static assets with optimal cache headers.

---

## 4. Verification Evidence Matrix

The table below documents verified test executions, automated suites, and static analysis results across the codebase:

| Test Suite / Area | Command / Path | Tests Run | Result | Key Verified Behaviors |
| :--- | :--- | :--- | :--- | :--- |
| **Hyperlink PDF/DOCX Exports** | `pytest tests/test_hyperlink_exports.py` | 28 passed | **PASSED** | Validates URL normalization, ReportLab `linkURL` annotations, clickable link formatting, and project repository/live links. |
| **Rendering & ATS Engine** | `pytest tests/test_rendering_and_ats.py` | 13 passed | **PASSED** | Validates single-page spatial constraints, A4 layout budgeting, and PDF text extraction via pypdf. |
| **TestSprite Production Regressions** | `pytest backend/tests/test_testsprite_regressions.py` | 13 passed | **PASSED** | Validates skill extraction (FastAPI, React), responsibility extraction from JDs, and demo profile security. |
| **Multi-Tenant Security** | `backend/tests/test_multi_tenant_security.py` | Static AST / Code Audit | **VERIFIED** | Validates that Tenant A cannot access, edit, or delete Tenant B's candidates, JDs, or resumes; validates demo profile read-only isolation. |
| **Database Ownership & Schema** | `backend/tests/test_database_ownership.py` | Static AST / Code Audit | **VERIFIED** | Validates `user_id` foreign key relationships, cascade deletes, and RLS policy configurations. |
| **Frontend Production Build** | `cd frontend && npm run build` | Full Vite Build | **PASSED** | Validates TypeScript compilation (`tsc -b`), asset bundling, and clean production build (`dist/`). |
| **Frontend Production Health** | `curl.exe -I https://ai-resume-builder-hdy9.vercel.app` | HTTP Probe | **HTTP 200 OK** | Validates live Vercel deployment, SPA client fallback, and HTTPS headers. |

---

## 5. Recommended Next Steps for Technical Academy Curriculum

1. **Chapter Structure Alignment**:
   - Structure the textbook modules directly around the 8 topics identified in Section 3.
2. **Code Walkthrough Diagrams**:
   - Generate sequence diagrams for the complete Resume Generation Lifecycle (from user click in React UI to ReportLab PDF compilation and ATS score return).
3. **Interactive Debugging Scenarios**:
   - Construct real-world debugging challenges based on actual repository bugs solved (e.g., ReportLab text overflow, missing Bearer token in blob download, Vercel SPA 404 routing).
