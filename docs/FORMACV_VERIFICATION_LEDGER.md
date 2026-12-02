# FormaCV Verification Ledger: Evidence & Truth Matrix
**Target Document:** Technical Interview Bootcamp Foundation  
**Repository:** `https://github.com/sujalkadam2906/ai-resume-builder.git`  
**Date of Audit:** November 26, 2026 (Task 04 Final Empirical Verification)  
**Auditor:** FormaCV Technical Reconnaissance Agent  

---

## 1. Executive Overview

This ledger serves as the authoritative, empirical record of system truths, runtime behaviors, architectural invariants, and testing evidence for the FormaCV platform.

### Evidence Classifications
- **EXECUTION VERIFIED**: Confirmed through direct test execution, shell command execution, or live HTTP response.
- **VERIFIED FROM SOURCE**: Directly corroborated by static inspection of application source code, AST, or configuration files.
- **STATIC TEST ONLY**: Asserted in unit test mock/AST checks, but not executed against live PostgreSQL or third-party cloud.
- **INFERENCE**: Technically grounded deduction based on design patterns, dependencies, or architectural trade-offs.
- **UNKNOWN**: Live runtime status, third-party dashboard configuration, or cloud state unprovable from local static assets.

---

## 2. Comprehensive Test Execution Ledger (Reconciled)

| Suite / Directory | Tests Collected | Passed | Failed | Duration | Verification Mode | Details / Failure Analysis |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `tests/` (Core Engine) | **64** | **62** | **2** | 15.03s | **EXECUTION VERIFIED** | **2 failures in `tests/test_jd_analysis.py`**: `test_canonical_synonyms` and `test_extract_keywords` assert that `"react.js"` / `"React"` expands to `"React 18"`. However, as part of the TestSprite regression hardening, `keywords.py` was specifically corrected to canonicalize to `"React"` (preventing false version expansion). The legacy unit test expectations were left un-updated. |
| `backend/tests/` (API & DB) | **99** | **99** | **0** | 32.83s | **EXECUTION VERIFIED** | All 99 FastAPI, security, multi-tenant, and database tests passed cleanly with 0 errors. |
| **Complete Repository Total** | **163** | **161** | **2** | 47.86s | **FULL SUITE EXECUTION** | 98.8% pass rate across the full 163-test repository inventory. |

---

## 3. Critical Claims Verification Matrix (Task 04)

| Claim | Source File / Function | Evidence Type | Result | Confidence | Interview-Safe Wording |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Complete Repository Test Pass Rate** | `tests/`, `backend/tests/` | **EXECUTION VERIFIED** | **161 passed, 2 failed out of 163** (47.86s total) | High | *"The test suite contains 163 collected tests, of which 161 pass; 2 legacy tests in `test_jd_analysis.py` fail because they assert outdated React 18 expansion superseded by TestSprite hardening."* |
| **Backend Database Role Privileges** | `backend/app/database/session.py:29-56` | **UNKNOWN / INFERENCE** | Connection string parsed from `DATABASE_URL` | Medium | *"The backend connects using a normalized SQLAlchemy psycopg3 URL; in Supabase standard setups, this defaults to the database superuser which bypasses RLS, making backend query scoping the true gate."* |
| **Database Ownership & RLS Protection** | `backend/alembic/versions/7a8f9c0d1e2b_add_user_ownership_and_rls.py`, `backend/app/api/v1/endpoints/resumes.py` | **VERIFIED FROM SOURCE** | RLS enabled on all 13 application tables; FastAPI enforces `user_id == current_user.user_uuid` | High | *"PostgreSQL Row-Level Security protects direct PostgREST/Supabase client access, while application-level query scoping (`user_id == current_user.user_uuid`) in FastAPI guards backend API requests."* |
| **Multi-Tenant Security Test Rigor** | `backend/tests/test_multi_tenant_security.py:105-374` | **EXECUTION VERIFIED** (on SQLite) | 6 tests passed against in-memory SQLite; does NOT execute against live PostgreSQL RLS | High | *"Multi-tenant security tests execute end-to-end against an in-memory database verifying HTTP 404/403 API scoping and identity spoofing resistance, but do not execute against live PostgreSQL RLS policies."* |
| **Deployed AI Provider Cascade Architecture** | `backend/app/services/resume_generation_service.py:94-104`, `src/resume_builder/ai/provider_manager.py` | **VERIFIED FROM SOURCE** | Direct import: `ResumeGenerationService.generate_draft` calls `ProviderManager.generate()` | High | *"The 6-tier AI provider fallback chain (`Gemini -> Groq -> Cohere -> OpenRouter -> Cloudflare -> Offline Engine`) is directly integrated into the deployed FastAPI resume generation endpoint."* |
| **PDF Single-Page Overflow Behavior** | `src/resume_builder/renderers/pdf_renderer.py:240-254` | **VERIFIED FROM SOURCE** | Retries 3 compression levels; returns `RenderResult` with actual `page_count` (which may be > 1); no fatal exception thrown | High | *"The PDF engine implements a closed-loop 3-tier compression heuristic; if an extreme document overflows after Level 3, it returns the rendered result with `page_count = 2` rather than failing the request."* |
| **PDF Prohibited Term Assertion** | `src/resume_builder/renderers/pdf_renderer.py:182-184` | **VERIFIED FROM SOURCE** | Throws `ValueError` if `"mechanical"` appears in rendered PDF text | High | *"PDF generation validates output text via pypdf and raises an explicit `ValueError` if prohibited domain keywords appear in the document."* |
| **Production Storage Persistence on Render** | `backend/app/services/resume_export_service.py:22-33`, `Dockerfile.backend:33` | **UNKNOWN / RISK** | Local disk path `storage/resumes/<slug>/`; no `render.yaml` disk volume declared in repo | Medium | *"Exported documents are cached on local container disk; without a persistent volume manually mounted in the Render cloud dashboard, cached files are wiped across container restarts and must be regenerated."* |
| **Document Regeneration Capability** | `backend/app/services/resume_export_service.py:59-75` | **VERIFIED FROM SOURCE** | PDF is generated on-demand from database `editable_manifest` JSON if file does not exist | High | *"Because the complete resume state is versioned in the database (`editable_manifest`), any missing or wiped disk cache can be reconstituted and re-exported deterministically on demand."* |
| **Vercel Client-Side Route Rewrites** | `frontend/vercel.json:1-8` | **VERIFIED FROM SOURCE** | Direct routing rewritten to `/index.html` | High | *"Client-side SPA routes are routed to `/index.html` via Vercel rewrites, preventing HTTP 404 errors on direct navigation or page refresh."* |
| **Production Frontend Health** | `https://ai-resume-builder-hdy9.vercel.app` | **EXECUTION VERIFIED** | **HTTP 200 OK** | High | *"The production frontend is deployed and active on Vercel with HTTPS and clean bundle execution."* |

---

## 4. Interview Claims Safety: What NOT to Claim

| Prohibited / Inaccurate Claim | Why It Is Inaccurate | Accurate Interview-Defensible Statement |
| :--- | :--- | :--- |
| *"All 163 tests in the repository pass."* | `tests/test_jd_analysis.py` has 2 failing tests (`test_canonical_synonyms` and `test_extract_keywords`) that still assert obsolete `"React 18"` expansion instead of canonical `"React"`. 161 tests pass and 2 fail. | *"161 out of 163 tests pass across the repository; 2 legacy unit tests in JD analysis fail because they expect an outdated skill expansion that was deliberately hardened in the core engine."* |
| *"Our security tests prove PostgreSQL RLS is working."* | Multi-tenant security tests run against SQLite using FastAPI dependency overrides. SQLite does not support PostgreSQL RLS. | *"Our security test suite proves application-level multi-tenant isolation, authorization gating, and identity spoofing prevention; PostgreSQL RLS is verified via offline DDL generation and migration syntax inspection."* |
| *"The PDF is guaranteed to be one page under all possible inputs."* | `render_pdf_guaranteed_one_page` applies 3 progressive compression levels, but if an absurdly large input (e.g., 5,000 words) still exceeds page 1 after level 3, it returns `page_count = 2` without raising an exception. | *"The PDF engine employs a 3-tier closed-loop compression heuristic to achieve single-page compliance under normal CV lengths, adjusting spacing, summarizing text, and trimming bullets."* |
| *"All API endpoints are protected by the same global middleware chain."* | Security headers and CORS are the only global middlewares. Authentication (`get_current_user`) and Rate Limiting (`user_rate_limit`) are explicit FastAPI route-level dependencies injected per route. | *"Global security headers and CORS are enforced via ASGI middleware, whereas JWT authentication and sliding-window rate limiting are implemented as modular, composable FastAPI route dependencies."* |
| *"Production storage is persistent."* | Document storage writes to local disk paths. Without an explicit persistent volume attached to the Render container in the Render cloud dashboard, files are wiped across container restarts. | *"Document storage is currently file-system backed with path traversal protection, with database tracking in `file_assets`; in a horizontal cloud deployment, this is designed to be swapped for an S3/R2 object storage adapter."* |
| *"The AI cascade is only used by the CLI."* | `backend/app/services/resume_generation_service.py` directly instantiates `ProviderManager()` and calls `generate()` during the HTTP `POST /api/v1/resumes/generate` request lifecycle. | *"The multi-provider AI cascade (`Gemini -> Groq -> Cohere -> OpenRouter -> Cloudflare -> Offline`) is shared between the CLI tools and the live deployed FastAPI resume generation service."* |
