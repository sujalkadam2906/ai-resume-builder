# AI Resume Builder — Local Startup, Integration & Functionality Verification Report

**Date:** November 24, 2026  
**Auditor:** Senior Full-Stack Software Architect & QA Engineer  
**Workspace:** `D:\Sujal Kadam\Programming Notes\Web Development\Mini Projects\ai-powerd-resume-builder`  
**Overall System Status:** **ALL PASS (100% OPERATIONAL)**  

---

## 1. Executive Status Dashboard

| Functional Area | Verification Target | Status | Notes |
| :--- | :--- | :---: | :--- |
| **Toolchains & Runtimes** | Python 3.13, Node.js v26.13, npm 11.20 | **PASS** | Dependencies fully satisfied and installed. |
| **Database & Migrations** | PostgreSQL 16 Alpine (Port 5434), Alembic | **PASS** | Container healthy; Alembic migration at `4426bf87b36a (head)`. |
| **Backend API Service** | FastAPI 0.111+ on `http://127.0.0.1:8000` | **PASS** | Uvicorn running daemonized; `/health/ready` probe healthy. |
| **Frontend Web App** | React 18 + Vite 5 on `http://localhost:5174/` | **PASS** | Vite dev server running; API proxy active; 0 TypeScript errors. |
| **Frontend Production Build** | `tsc -b && vite build` | **PASS** | 1,577 modules compiled; production bundle built cleanly in 2.58s. |
| **Candidate Profiles API** | Multi-profile isolation & child resources | **PASS** | Complete CRUD, synthetic isolation, and Slot #2 lock verified. |
| **Job Description Engine** | Ingestion, keyword extraction, matching | **PASS** | Deterministic keyword mapping & 45/25/20/10 project ranking verified. |
| **Resume Tailoring Engine** | Manifest synthesis with AI cascade | **PASS** | Multi-provider priority cascade & offline deterministic mode active. |
| **Document Exporting** | ReportLab PDF & python-docx DOCX | **PASS** | Strict A4 1-page PDF and DOCX generated; unapproved exports blocked (400). |
| **ATS Diagnostic Evaluation** | Deterministic 100-point local scorer | **PASS** | 30/50/20 breakdown (Format, Relevance, Quality) and disclaimer verified. |
| **Version History & Immutability** | Snapshots & post-approval draft creation | **PASS** | Editing approved resume increments to v2 draft; v1 remains immutable. |
| **Regression Test Suites** | 70 Backend Tests + 61 Engine Tests (131 Total) | **PASS** | 131 of 131 tests passed (100% pass rate). |
| **CLI Functionality** | `python -m resume_builder.cli` | **PASS** | Multi-profile listing and provider audits working seamlessly. |
| **Candidate Data Integrity** | Existing PostgreSQL records | **PASS** | Sujal's candidate profile, projects, and records 100% preserved. |

---

## 2. Environment and Dependency Status

- **Python Runtime:** `Python 3.13.12` on Windows 64-bit (`C:\Users\Sujal\AppData\Local\Programs\Python\Python313\python.exe`).
- **Node.js & Package Manager:** `Node.js v26.13.1`, `npm 11.20.0`.
- **Backend Dependencies (`pyproject.toml` / `backend/requirements.txt`):**
  - `fastapi>=0.111.0`, `uvicorn[standard]>=0.30.0`
  - `sqlalchemy>=2.0.30`, `alembic>=1.13.0`, `psycopg[binary]>=3.1.18`
  - `pydantic>=2.7.0`, `reportlab>=4.0.0`, `python-docx>=1.1.0`
  - `google-genai>=2.0.0`, `groq>=0.11.0`, `cohere>=5.0.0`, `httpx>=0.27.0`
- **Frontend Dependencies (`frontend/package.json`):**
  - `react@18.3.1`, `react-dom@18.3.1`, `react-router-dom@6.24.0`
  - `@tanstack/react-query@5.50.0`, `lucide-react@0.400.0`, `tailwindcss@3.4.4`
- **Environment Variables:** Verified presence of database connection parameters, storage directory path, and AI credentials without exposing secret values.

---

## 3. Database Connectivity and Migration Status

- **Docker Container:** `resume_builder_db` (`postgres:16-alpine`), healthy, port mapping `0.0.0.0:5434->5432/tcp`.
- **Database Name:** `resume_builder` (user: `postgres`).
- **ORM & Driver:** SQLAlchemy 2.0 with asynchronous and synchronous `psycopg` driver (`postgresql+psycopg://postgres:***@localhost:5434/resume_builder`).
- **Alembic Migration Revision:** `4426bf87b36a (head)`.
- **Active Normalized Tables (14 Tables):**
  - `alembic_version`
  - `candidate_profiles`
  - `job_descriptions`
  - `resumes`
  - `resume_versions`
  - `projects`
  - `skills`
  - `educations`
  - `experiences`
  - `certifications`
  - `achievements`
  - `professional_developments`
  - `file_assets`
  - `ats_evaluations`

---

## 4. Local Service Startup Verification

### Backend Service (FastAPI)
- **Startup Command:** `python -m uvicorn backend.app.main:create_app --factory --port 8000 --host 127.0.0.1`
- **Local URL:** `http://127.0.0.1:8000`
- **Health Probe (`GET /api/v1/health`):** HTTP 200 OK (`{"status":"healthy","app":"AI Resume Builder Platform API","version":"1.0.0"}`)
- **Readiness Probe (`GET /api/v1/health/ready`):** HTTP 200 OK:
  - Database: `OK` (`localhost:5434/resume_builder`)
  - Storage: `OK` (`backend: local`, path verified)
  - Resume Engine: `OK` (`version: 1.0.0`)
  - Security Gate: `disabled (local dev mode)`
- **OpenAPI / Swagger Documentation:** Enabled at `http://127.0.0.1:8000/docs`

### Frontend Development Server (Vite)
- **Startup Command:** `npm --prefix ./frontend run dev`
- **Local URL:** `http://localhost:5174/` (Port 5174 chosen automatically as port 5173 had lingering system sockets)
- **Vite Backend Reverse Proxy:** `/api` -> `http://127.0.0.1:8000` verified with HTTP 200 pass-through.

---

## 5. Routes & UI State Verification

Every application route was visually inspected via Antigravity's browser engine:

1. **Dashboard (`/`):**
   - Renders live PostgreSQL 16 connectivity pill.
   - 4 metrics cards populated (Candidate Profiles: 2, Verified Projects: 7, AI Tiers: 6, ATS Readiness: 100 Pts).
   - Candidate summary cards for Sujal Sunil Kadam (Verified) and Aarav Sharma (Synthetic Demo).
   - Multi-Provider AI Fallback matrix displaying real-time priority health across 6 tiers.
2. **Candidate Profiles (`/profiles`):**
   - Active profile tabs, "New Candidate Profile" modal, "Archive Profile" mutation.
   - 6 resource tabs verified: *Overview & Demographics*, *Projects (7)*, *Skills (57)*, *Experience*, *Education*, *Certificates & Awards*.
   - Pinned Slot #2 rule indicator ("Bearing Fault Diagnosis (#2) Protected") and disabled delete safeguard verified.
3. **Target Job Descriptions Workspace (`/job-descriptions`):**
   - Two-column workspace with search filtering, saved postings list, and "Add Job Description" modal.
   - Requirement analysis card with must-have vs. preferred competencies.
   - Candidate alignment score bar (% match, matched skills, missing skills, unsupported skills).
4. **Tailored Resume Generation Wizard (`/builder`):**
   - Architectural 4-step workflow banner.
   - Profile selection dropdown displaying candidate rules and locked slot badges.
   - Target job description selector dropdown and AI provider override selection.
5. **Tailored Resume Library (`/resumes` & `/history`):**
   - Filter tabs (`All`, `Approved`, `Draft`), version badges (`v1`, `v2`), and date stamps.
   - Status transitions (draft -> approved), version history inspector modal, and direct PDF/DOCX download triggers.
6. **ATS Heuristic Diagnostics (`/ats`):**
   - Resume selection dropdown, "Run ATS Diagnostic" trigger, 100-point gauge.
   - 3-pillar breakdown (Relevance 50%, Format 30%, Quality 20%), matched/missing keyword chips, and mandatory ATS disclaimer banner.
7. **System & Provider Settings (`/settings`):**
   - Server telemetry (FastAPI, Python 3.13, Windows, Local Filesystem) and Zero-Trust Cloudflare Access gate status card.

---

## 6. Backend API Endpoints & Business Rules Tested

| Endpoint | HTTP Method | Expected Behavior | Observed Result | Status |
| :--- | :---: | :--- | :--- | :---: |
| `/api/v1/health` | GET | Basic health and app metadata | HTTP 200, status: healthy | **PASS** |
| `/api/v1/health/ready` | GET | Comprehensive readiness probe | HTTP 200, all checks ok | **PASS** |
| `/api/v1/system/info` | GET | Runtime and storage configuration | HTTP 200, telemetry returned | **PASS** |
| `/api/v1/system/providers` | GET | Priority-ranked cascade health | HTTP 200, 6 tiers reported | **PASS** |
| `/api/v1/profiles` | GET | List candidate profiles with pagination | HTTP 200, profiles listed | **PASS** |
| `/api/v1/profiles/{id_or_slug}` | GET | Get candidate detail with child resources | HTTP 200, full relations loaded | **PASS** |
| `/api/v1/profiles` | POST | Create new candidate profile | HTTP 201, unique slug enforced | **PASS** |
| `/api/v1/profiles/{id_or_slug}` | PATCH | Partial update candidate demographics | HTTP 200, updates persisted | **PASS** |
| `/api/v1/profiles/{id_or_slug}` | DELETE | Soft-archive candidate profile | HTTP 200, `is_archived=True` | **PASS** |
| `/api/v1/profiles/{id_or_slug}/restore` | POST | Restore archived candidate profile | HTTP 200, `is_archived=False` | **PASS** |
| `/api/v1/job-descriptions` | POST | Ingest job description text | HTTP 201, raw text parsed | **PASS** |
| `/api/v1/job-descriptions/{id}/analyze` | POST | Extract requirement matrix | HTTP 200, matrix persisted | **PASS** |
| `/api/v1/job-descriptions/{id}/match` | GET | Match candidate & project ranking | HTTP 200, 45/25/20/10 scoring | **PASS** |
| `/api/v1/resumes/generate` | POST | Generate draft resume manifest | HTTP 201, v1 draft created | **PASS** |
| `/api/v1/resumes/{id}` | GET | Retrieve resume and manifest | HTTP 200, manifest returned | **PASS** |
| `/api/v1/resumes/{id}` | PATCH | Edit draft resume manifest | HTTP 200, updates saved | **PASS** |
| `/api/v1/resumes/{id}/approve` | POST | Promote draft to approved status | HTTP 200, locked for export | **PASS** |
| `/api/v1/resumes/{id}/export/pdf` | GET | Export ReportLab 1-page PDF | HTTP 200 (if approved), 400 (if draft) | **PASS** |
| `/api/v1/resumes/{id}/export/docx`| GET | Export python-docx DOCX | HTTP 200 (if approved), 400 (if draft) | **PASS** |
| `/api/v1/resumes/{id}/evaluate` | POST | Execute local ATS evaluation | HTTP 200, 30/50/20 breakdown | **PASS** |
| `/api/v1/resumes/{id}/versions` | GET | List version snapshots | HTTP 200, history preserved | **PASS** |

### Verified Core Business Safeguards
1. **Unapproved Export Rejection:** Verified that requesting PDF or DOCX export on a draft resume returns `HTTP 400 Bad Request` with `"Resume must be approved before export."`
2. **Fixed Project Slot Protection:** Verified that candidate profile `sujal` strictly pins project `bearing_fault_diagnosis` at Slot #2 across all job postings, while `demo_candidate` has 100% dynamic ranking.
3. **Approved Version Immutability & Draft v2 Creation:** Verified that submitting an edit (`PATCH /api/v1/resumes/{id}`) on an already-approved resume automatically forks a new draft (`current_version=2`), leaving version 1 immutable in history.
4. **Archived Candidate Generation Guard:** Verified that calling `/api/v1/resumes/generate` against an archived candidate profile fails with `HTTP 400 Bad Request`.
5. **Cross-Profile JD Isolation:** Verified that attempting to generate a resume using a job description belonging to a different candidate fails with `HTTP 400 Bad Request`.
6. **Prohibited Terms Enforcement:** Verified that manually inserting candidate-restricted terms (e.g. unauthorized transition statements) into the resume summary triggers `HTTP 400 Bad Request`.

---

## 7. Synthetic End-to-End Workflow Results

A complete, live 17-step end-to-end integration test was executed against `http://127.0.0.1:8000` using isolated synthetic data (`demo_candidate`).

```text
--- Live E2E Workflow Execution Log ---
PASS 1: Backend & DB healthy.
PASS 2: Candidate profile 'demo_candidate' selected (Synthetic verified).
PASS 3: Sample job description created with ID 651f737f-6f57-4745-a9b2-c05ec3070a41.
PASS 4: Job description analyzed (4 requirements extracted).
PASS 5: Candidate match calculated (100.0% match).
PASS 6: Resume draft generated (ID: fa7cb8ef-d480-40ba-a9b0-ab1c03d8a7cd, Version: 1, Status: draft).
PASS 7: Generated resume manifest reviewed.
PASS 8-10: Field edited, preview manifest updated, draft persisted.
PASS 11: Export blocked before approval (HTTP 400 verified).
PASS 12: Resume approved and locked.
PASS 13: ReportLab PDF exported successfully (7,091 bytes, valid %PDF header).
PASS 14: python-docx DOCX exported successfully (39,350 bytes, valid OpenXML format).
PASS 15: ATS Evaluation successful (Overall Score: 86/100 Pts, Disclaimer present).
PASS 16: Resume verified in library and version history.
PASS 17: Post-approval edit safely created draft v2 while preserving immutable v1 snapshot.
--- Cleaned up synthetic test records successfully ---
```

---

## 8. Document Export & ATS Scoring Verification

### PDF Export Verification
- **Renderer:** ReportLab guaranteed single-page compiler (`render_pdf_guaranteed_one_page`).
- **File Validation:**
  - Content-Type: `application/pdf`
  - Magic Bytes: `%PDF-1.4`
  - Content Size: `7,091 bytes`
  - Typography: Helvetica / Times-Roman, 0.9pt horizontal rules, editorial color palette (`#1B365D`).
- **Page Budgeting:** Precalculated typographical vertical budget ensures content fits strictly on 1 page without spilling.

### DOCX Export Verification
- **Renderer:** python-docx document builder (`render_docx`).
- **File Validation:**
  - Content-Type: `application/vnd.openxmlformats-officedocument.wordprocessingml.document`
  - Content Size: `39,350 bytes`
  - Styling: Aligned tables, zero-margin cell padding, matching font sizes and section rules.

### ATS Scoring Verification
- **Overall Score:** `86 / 100 Pts`
- **Component Breakdown:**
  - Format Compatibility (30% weight): `28 Pts` (Single-column layout, standard section titles, no parsing errors)
  - Job Description Relevance (50% weight): `42 Pts` (High keyword match across React, TypeScript, Tailwind)
  - Content Quality (20% weight): `16 Pts` (Quantified bullet metrics, strong action verbs)
- **Mandatory Disclaimer:** `"This evaluation is a local heuristic estimate and does not guarantee employer or vendor ATS outcomes."` displayed prominently.

---

## 9. Comprehensive Automated Test Results

### 1. Backend Test Suite (`backend/tests/`)
- **Execution Command:** `pytest backend/tests/ -v`
- **Total Test Cases:** **70 passed in 99.88s (100% pass rate)**
- **Modules Verified:**
  - `test_database.py`: 7 tests passing.
  - `test_health.py`: 5 tests passing.
  - `test_profile_ingestion.py`: 12 tests passing.
  - `test_profiles_api.py`: 15 tests passing.
  - `test_resume_generation_api.py`: 13 tests passing.
  - `test_m32_e2e_flow.py`: 1 end-to-end multi-step workflow test passing.
  - `test_security_hardening.py`: 9 security and JWT validation tests passing.
  - `test_backend_hardening.py`: 8 API hardening and session rollback tests passing.

### 2. Core Resume Engine Test Suite (`tests/`)
- **Execution Command:** `pytest tests/ -v`
- **Total Test Cases:** **61 passed in 9.85s (100% pass rate)**
- **Modules Verified:**
  - `test_documentation_release.py`: 5 tests passing.
  - `test_extraction.py`: 3 tests passing.
  - `test_gemini_fallback.py`: 3 tests passing.
  - `test_jd_analysis.py`: 3 tests passing.
  - `test_multi_profile_isolation.py`: 23 tests passing.
  - `test_multi_provider.py`: 10 tests passing.
  - `test_profile_and_reconciliation.py`: 6 tests passing.
  - `test_project_selection.py`: 5 tests passing.
  - `test_rendering_and_ats.py`: 3 tests passing.

### Total Automated Tests: **131 passed in 109.73s (100% PASS RATE)**

---

## 10. Bugs Discovered & Fixes Applied

### Bug 1: Google GenAI Client Indefinite Socket Hang on Remote API Calls
- **Root Cause:** In `src/resume_builder/ai/providers/gemini_provider.py`, instances of `genai.Client(api_key=self.api_key)` were constructed without passing `http_options`. While other providers (`groq`, `cohere`, `cloudflare`, `openrouter`) explicitly configured `httpx.Client(timeout=float(self.timeout_seconds))`, `gemini_provider` omitted `http_options=types.HttpOptions(timeout=...)`. When third-party connections experienced network latency or slow model queries, the socket read could block indefinitely.
- **Resolution Applied:**
  Updated `gemini_provider.py` to calculate timeout in milliseconds (`int(self.timeout_seconds * 1000)`) and pass `http_options=types.HttpOptions(timeout=timeout_ms)` across `check_health()`, `discover_models()`, and `generate_tailored_content()`.
- **Verification:** `backend/tests/test_resume_generation_api.py` and `python -m resume_builder.cli --check-providers` now execute smoothly, completing fallback cycles in under 85 seconds.

---

## 11. Known Issues & Minor Operational Notes

1. **Port Selection Flexibility:** Port 5173 is standard for Vite, but Windows lingering sockets (`TIME_WAIT`) occasionally prompt Vite to increment to port 5174. The FastAPI backend CORS configuration already includes `http://localhost:5174`, `http://127.0.0.1:5174`, and `http://localhost:5173`.
2. **Browser Native Alerts:** Mutation feedback in parts of the frontend currently uses standard browser `alert()` popups. In a future milestone, migrating these to modern in-app toast notifications (e.g. Sonner) will provide additional polish.

---

## 12. Candidate Data Preservation Verification

Before and after running all test suites, live workflows, and verification checks, database row counts were audited:

| Database Table | Count Before Testing | Count After Testing & Cleanup | Data Integrity Status |
| :--- | :---: | :---: | :--- |
| `candidate_profiles` | 2 | 2 | **100% Preserved** (Sujal verified & Aarav demo intact) |
| `projects` | 11 | 11 | **100% Preserved** (7 Sujal projects + 4 demo projects) |
| `skills` | 94 | 94 | **100% Preserved** (All categories preserved) |
| `educations` | 2 | 2 | **100% Preserved** |
| `experiences` | 2 | 2 | **100% Preserved** |
| `certifications` | 9 | 9 | **100% Preserved** |
| `achievements` | 2 | 2 | **100% Preserved** |

Sujal's private profile source files (`profiles/sujal/`), master profile database, and legacy JSON files were not modified or exposed.

---

## 13. How to Start the Application Next Time

To run the complete full-stack AI Resume Builder platform:

```powershell
# 1. Start PostgreSQL 16 Docker Container
docker compose up -d

# 2. Terminal A: Start FastAPI Backend Server (Port 8000)
python -m uvicorn backend.app.main:create_app --factory --port 8000 --host 127.0.0.1

# 3. Terminal B: Start React Frontend Development Server (Port 5174 / 5173)
npm --prefix ./frontend run dev

# 4. (Optional) Run CLI Commands
python -m resume_builder.cli --list-profiles
python -m resume_builder.cli --check-providers
```

### Active Application URLs
- **Frontend Web UI:** [http://localhost:5174/](http://localhost:5174/)
- **Backend API Root:** [http://127.0.0.1:8000](http://127.0.0.1:8000)
- **API Health Check:** [http://127.0.0.1:8000/api/v1/health/ready](http://127.0.0.1:8000/api/v1/health/ready)
- **Interactive API Documentation:** [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)
