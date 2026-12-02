# FormaCV — Production Deployment Readiness Checklist

**Last Verified:** December 2, 2026

## 1. Database Migration (PostgreSQL / Supabase)

New tables (`github_connections`, `github_repositories`, `resume_imports`), new columns (`projects.source_type`, `projects.github_repo_id`, `resumes.template_id`, `resumes.theme_config`), PostgreSQL `auth.users` foreign keys, and Row-Level Security (RLS) policies were added in migration `9b2d4e6f8a1c`.

Before promoting the updated backend to production:

```bash
# 1. Verify pending migration chain
alembic current

# 2. Preview DDL safely if desired
alembic upgrade 9b2d4e6f8a1c --sql

# 3. Apply migration against target PostgreSQL database
alembic upgrade head
```

**Included RLS & Tenant Isolation Guarantees:**
- `github_connections`, `github_repositories`, and `resume_imports` enforce `user_id = auth.uid()` policies in PostgreSQL alongside FastAPI application-layer ownership filtering.
- `GitHubConnection.access_token_encrypted` stores Fernet-encrypted OAuth/PAT tokens (never plaintext or returned in API schemas).

---

## 2. Backend Environment Variables (Render / Docker)

All existing required variables remain unchanged (`DATABASE_URL`, `APP_ENV=production`, `SUPABASE_URL`, `CORS_ORIGINS`, AI provider keys). Configure these **new** variables in production (`backend/app/config.py` / `.env.example`):

| Variable | Purpose | Production Requirement |
| :--- | :--- | :--- |
| `GITHUB_TOKEN_ENCRYPTION_KEY` | Fernet 32-byte url-safe base64 key encrypting stored GitHub tokens | **Required** (`python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`) |
| `APP_SECRET_KEY` | HMAC-SHA256 signing key for OAuth `state` parameter | **Required** (random 32+ char secret) |
| `GITHUB_CLIENT_ID` | GitHub OAuth App Client ID | Required for GitHub OAuth flow (PAT connect works without OAuth) |
| `GITHUB_CLIENT_SECRET` | GitHub OAuth App Client Secret | Required for GitHub OAuth flow |
| `GITHUB_REDIRECT_URI` | Public callback URL (`https://<backend-domain>/api/v1/github/oauth/callback`) | Required for GitHub OAuth flow; must match GitHub OAuth App settings |
| `FRONTEND_URL` | Deployed Vercel frontend origin (`https://ai-resume-builder-hdy9.vercel.app`) | **Required** for OAuth post-callback redirect back to `/github` |
| `RATE_LIMIT_GITHUB_SYNC_PER_MINUTE` | Per-user sync throttle (default `10`) | Optional tuning |
| `RATE_LIMIT_IMPORT_PER_MINUTE` | Per-user resume upload throttle (default `10`) | Optional tuning |

Ensure `CORS_ORIGINS` includes your deployed Vercel origin (`https://ai-resume-builder-hdy9.vercel.app`).

---

## 3. Frontend Environment Variables (Vercel)

Configured in `frontend/`:

| Variable | Value / Purpose |
| :--- | :--- |
| `VITE_API_BASE_URL` | Deployed FastAPI backend origin (e.g. `https://ai-resume-builder-backend-mpjz.onrender.com`) |
| `VITE_SUPABASE_URL` | Supabase project URL (`frontend/src/lib/supabase.ts` now degrades gracefully on public routes if unset locally) |
| `VITE_SUPABASE_ANON_KEY` | Supabase anon key |

`frontend/vercel.json` contains the SPA rewrite rule routing `/(.*)` -> `/index.html`.

---

## 4. Verification Status Summary

### Directly Verified
- **Backend + Core Engine Tests**: `$env:PYTHONPATH="src"; python -m pytest tests backend/tests --tb=short` -> **176 passed in 43.39s** (0 failures, 0 skipped), covering multi-tenant security, profile ingestion/isolation, JD analysis/matching, GitHub crypto/discovery/scoring/sync, real PDF/DOCX resume import validation/extraction/`merge`/`replace`/`create_new`/discard, 6 templates PDF/DOCX rendering with `hidden_sections` & `section_order` parity, duplicate/delete/AI-assist Studio endpoints, and strict security headers.
- **Alembic Head & Offline DDL Generation**: Verified single Alembic head `9b2d4e6f8a1c` (`alembic -c backend/alembic.ini heads`) and `alembic -c backend/alembic.ini upgrade 9b2d4e6f8a1c --sql` PostgreSQL DDL + RLS policies.
- **Frontend Production Build**: `cd frontend; npm run build` (`tsc -b && vite build`) -> **0 TypeScript errors**, chunked code-split production bundle built in **4.07s**.
- **Live Production Origin Verification**:
  - `https://ai-resume-builder-hdy9.vercel.app` -> **HTTP 200 OK** (active Vercel frontend; `hdy9p` returns 404).
  - `https://ai-resume-builder-backend-mpjz.onrender.com/api/v1/health` -> **HTTP 200 OK** (`status: healthy`, `environment: production`).
- **Browser Visual & Functional QA (`http://localhost:5173` + `http://127.0.0.1:8000`)**:
  - Verified `/api/v1/resumes/templates` via Vite proxy (`200 OK`, 6 templates) and `/openapi.json` (`200 OK`, 57 paths).
  - Verified Landing (`/`), `/login`, `/signup`, `/forgot-password`, and unauthenticated `/builder` & `/github` redirects across Desktop (`1440x900`), Tablet (`768x1024`), and Mobile (`390x844`) viewports with zero console errors, zero page errors, and zero horizontal overflow.

### Pending Live Environment Verification (Post-Deploy)
- Interactive end-to-end QA of authenticated workspace routes (`/dashboard`, `/github`, `/import`, `/builder` Resume Studio, `/resumes`) requires an active Supabase session + PostgreSQL database + optional live GitHub OAuth credentials in the deployed environment.

---

## 5. Production Database Backup, Release Sequence & Rollback

### Pre-Migration Database Backup
Run before executing `alembic upgrade head`:
```bash
# Option A: Direct PostgreSQL logical dump against production DATABASE_URL
pg_dump "$PRODUCTION_DATABASE_URL" --format=custom --no-owner --no-privileges -f "formacv_pre_9b2d4e6f8a1c_$(date +%Y%m%d_%H%M%S).dump"

# Option B: Create a manual Supabase Dashboard backup/snapshot prior to migration
```

### Safe Zero-Downtime Rollout Sequence
Migration `9b2d4e6f8a1c` is **strictly additive** (only `ADD COLUMN` with `server_default` and `CREATE TABLE`), so the existing pre-upgrade backend stays operational while the migration runs:
1. Back up production PostgreSQL.
2. Run `alembic -c backend/alembic.ini upgrade head` against production `DATABASE_URL` (applies `9b2d4e6f8a1c`).
3. Configure new Render environment variables (`GITHUB_TOKEN_ENCRYPTION_KEY`, `APP_SECRET_KEY`, `FRONTEND_URL=https://ai-resume-builder-hdy9.vercel.app`, `CORS_ORIGINS`, and GitHub OAuth credentials).
4. Stage and commit **only** release files (`backend/`, `frontend/`, `src/`, `tests/`, `.env.example`, `docs/` — **do not** commit untracked `academy/` unless intended separately), then push `main` to `origin`.
5. Wait for Render backend deploy (`GET /api/v1/health` -> `200`, `GET /api/v1/resumes/templates` -> `200`) and Vercel frontend deploy (`https://ai-resume-builder-hdy9.vercel.app` -> `200`).
6. Run authenticated post-deploy smoke test (`/import`, `/github`, `/builder`, PDF/DOCX export).

### Rollback Procedure
- **Frontend (Vercel)**: In Vercel Dashboard -> Deployments -> select previous production deployment -> **Promote to Production** (instant edge rollback, zero rebuild).
- **Backend (Render)**: In Render Dashboard -> Events/Deploys -> **Rollback to previous deploy** (or `git revert <release-commit>` and push). Existing backend continues working even with `9b2d4e6f8a1c` applied because all schema changes are additive.
- **Database (Only if full schema revert is required)**:
  ```bash
  alembic -c backend/alembic.ini downgrade 7a8f9c0d1e2b
  # Or restore from the pre-migration pg_dump / Supabase snapshot
  ```
