# FormaCV Technical Academy: Master Plan & Curriculum Specification

**Product Name:** FormaCV Technical Academy  
**Subtitle:** Engineering Intelligence  
**Document Version:** 1.0.0  
**Status:** LOCKED & OPERATIONAL  
**Target:** Engineering Interview Bootcamp & Production Systems Mastery  
**Repository Source:** `https://github.com/sujalkadam2906/ai-resume-builder.git`  
**Date of Lockdown:** November 26, 2026  

---

## 1. Executive Vision & Pedagogical Philosophy

FormaCV Technical Academy is a rigorous, dual-track engineering bootcamp platform designed to transform software engineers into top-1% system builders and interview-ready engineering candidates.

Instead of teaching generic algorithms or trivial todo-list tutorials, the Academy teaches software engineering through the lens of a **production-grade, verified cloud platform**: **FormaCV (AI Resume Builder)**.

### Core Principles
1. **Source-Grounded Truth**: Every architectural claim, system constraint, and code pattern is anchored in verified source code (`backend/app/`, `src/resume_builder/`, `frontend/src/`) and test evidence.
2. **First-Principles Systems Engineering**: Concepts are broken down from low-level mechanics (asymmetric crypto, OS processes, ReportLab coordinate math, sliding-window deques) up to cloud-scale distributed trade-offs.
3. **No Fluff & No Fake Answers**: Lessons strictly distinguish between `[VERIFIED FACT]`, `[INFERENCE]`, and `[UNKNOWN]`.
4. **Interview-Defensible Knowledge**: Every topic concludes with active recall flashcards, edge-case failure modes, and senior-level architectural defense questions.

---

## 2. Curriculum Architecture: The Dual-Track Framework

The curriculum is structured into two complementary tracks designed to eliminate duplicate teaching while creating seamless cross-links:

```
┌────────────────────────────────────────────────────────────────────────┐
│                   FORMACV TECHNICAL ACADEMY CURRICULUM                 │
├──────────────────────────────────┬─────────────────────────────────────┤
│  TRACK 1: 20 CORE FUNDAMENTALS   │    TRACK 2: FORMACV DEEP DIVES      │
│  (Universal Engineering Theory)  │  (Applied Production Architecture)  │
├──────────────────────────────────┼─────────────────────────────────────┤
│ • Fundamentals 01-05: Web & Auth │ • Deep Dive 01: Multi-Tenant RLS    │
│ • Fundamentals 06-10: DB & Cache │ • Deep Dive 02: ReportLab Engine    │
│ • Fundamentals 11-15: Async & AI │ • Deep Dive 03: 6-Tier AI Cascade   │
│ • Fundamentals 16-20: Arch & Ops │ • Deep Dive 04: Hybrid ATS Scorer   │
│                                  │ • Deep Dive 05: In-Memory Limiter   │
│                                  │ • Deep Dive 06: Schema Migrations   │
│                                  │ • Deep Dive 07: Storage Persistence │
│                                  │ • Deep Dive 08: React Query Cache   │
└──────────────────────────────────┴─────────────────────────────────────┘
```

---

## 3. Track 1: The 20 Engineering Fundamentals (Prerequisite-Ordered)

| Module ID | Module Title | Category | Core Concept | FormaCV Direct Connection |
| :--- | :--- | :--- | :--- | :--- |
| **F01** | Computer & Software Fundamentals | Core Foundations | CPU execution, memory hierarchy, processes vs threads, I/O bottlenecks | ReportLab CPU/memory footprint vs Chrome zombie processes |
| **F02** | Programming Fundamentals | Core Foundations | Data structures, algorithms, recursion, OOP vs functional paradigms | Project ranking weights, dictionary matching, regex tokenizers |
| **F03** | JavaScript Deep Foundations | Web & Language | Event loop, execution context, microtasks/macrotasks, closures, prototypes | React event dispatching, async fetch handling in browser |
| **F04** | Internet & Networking | Web Infrastructure | TCP/IP model, DNS resolution, sockets, UDP, TLS 1.3 handshake | Supabase JWKS HTTP retrieval, Render reverse proxy routing |
| **F05** | HTTP & Web Communication | Web Infrastructure | HTTP/1.1 vs HTTP/2 vs HTTP/3, headers, status codes, streaming | Streaming PDF `FileResponse` chunks, Vercel edge delivery |
| **F06** | HTML/CSS Essentials | Frontend Foundations | Semantic HTML, CSS box model, Flexbox, Grid, DOM tree | Resume layout geometry, Tailwind CSS utility classes |
| **F07** | TypeScript | Frontend Engineering | Static typing, generics, utility types, union/discriminated unions | Type-safe API client, Zod schemas, React component props |
| **F08** | React Core | Frontend Engineering | Components, JSX, props, state, lifecycle, Reconciliation, Virtual DOM | React 18 SPA components, responsive resume editor form |
| **F09** | React Advanced Essentials | Frontend Engineering | Custom hooks, Context API, memoization, TanStack Query cache | `AuthContext`, `ActiveProfileContext`, `QueryClient` cache |
| **F10** | Python Backend Fundamentals | Backend Engineering | Type hinting, GIL, memory management, decorators, virtualenvs | Core engine Python 3.12 library (`src/resume_builder/`) |
| **F11** | Backend & REST API Design | API Engineering | HTTP verbs, RFC status codes, idempotency, REST maturity models | Strict PATCH partial profile updates, 405 Method Not Allowed |
| **F12** | FastAPI | Backend Engineering | ASGI event loop, dependency injection (`Depends`), Pydantic models | FastAPI application factory, lifespan management, route routers |
| **F13** | Database & SQL | Data Systems | Relational models, SQL queries, joins, aggregations, DDL vs DML | 13 relational tables, UUID primary keys, cascade deletes |
| **F14** | Database Engineering | Data Systems | ACID transactions, isolation levels, B-Trees, connection pooling | SQLAlchemy psycopg3 pooling, session rollback guards |
| **F15** | Authentication & Authorization | Security & Identity | Asymmetric JWTs, RS256 vs HS256, JWKS rotation, RBAC vs ABAC | Supabase JWKS asymmetric signature verification (`auth.py`) |
| **F16** | Application Security | Security & Defense | OWASP Top 10, CSP, HSTS, XSS, CSRF, Path Traversal defense | Security headers middleware, file export slug sanitization |
| **F17** | Architecture & Clean Code | System Architecture | Layered Architecture, Repository pattern, separation of concerns | Layered Service-Repository pattern with Embedded Domain Engine |
| **F18** | Git & Development Workflow | Development Ops | Branching models, rebasing, merge conflicts, pull request workflows | Feature branch workflows, safe Alembic migration commits |
| **F19** | Testing & Debugging | Quality Assurance | Unit, Integration, End-to-End, pytest fixtures, regression tests | 163-test repository inventory, TestSprite regression suite |
| **F20** | Build, Deployment & System Design | Operations & Systems | Docker multi-stage builds, 12-factor apps, SPA routing, rate limiting | `Dockerfile.backend`, Vercel SPA rewrites, in-memory rate limiter |

---

## 4. Track 2: The FormaCV Deep Dives (Applied Production Engineering)

| Deep Dive ID | Deep Dive Title | Core Focus & Code References | Interview Takeaway |
| :--- | :--- | :--- | :--- |
| **DD01** | Multi-Tenant Authorization & Database RLS | `backend/app/core/auth.py`, `backend/alembic/versions/7a8f9c0d1e2b*`, `backend/tests/test_multi_tenant_security.py` | Explain defense-in-depth: Why application query scoping is mandatory when backend DB pool uses `BYPASSRLS`. |
| **DD02** | Guaranteed Single-Page A4 Layout Engine | `src/resume_builder/renderers/pdf_renderer.py`, `components.py`, `compression_engine.py` | Coordinate budgeting ($777.89\text{ pt}$), closed-loop 3-tier compression, and native PDF `/Annots` hyperlink generation. |
| **DD03** | 6-Tier AI Provider Orchestration | `src/resume_builder/ai/provider_manager.py`, `providers/offline_provider.py` | Cascading failovers (`Gemini -> Groq -> Cohere -> OpenRouter -> Cloudflare -> Offline`) and zero-downtime offline determinism. |
| **DD04** | Hybrid ATS Readiness Scoring Engine | `src/resume_builder/ats/scorer.py`, `src/resume_builder/jd_analysis/matcher.py` | Why evaluating compiled binary PDF text via `pypdf` trumps database strings; Candidate Alignment vs Document Readiness. |
| **DD05** | In-Memory Sliding-Window Rate Limiter | `backend/app/core/rate_limiter.py` | Double-ended queue algorithm, dual per-user and per-IP quotas, and horizontal multi-worker Redis scaling trade-offs. |
| **DD06** | Zero-Downtime Database Migration & Backfill | `backend/alembic/versions/4426bf87b36a*`, `7a8f9c0d1e2b*` | Alembic revision progression, fail-closed PL/pgSQL ownership backfill, and foreign key cascading. |
| **DD07** | Storage Architecture & Ephemeral Containers | `backend/app/services/resume_export_service.py`, `Dockerfile.backend` | Local file writes in ephemeral containers vs database-driven on-demand document reconstitution and S3 offloading. |
| **DD08** | Modern React SPA Cache & Navigation | `frontend/src/App.tsx`, `frontend/src/services/api.ts`, `frontend/vercel.json` | Server state sync via React Query, automatic Bearer token injection with refresh, and edge URL rewrites. |

---

## 5. Interview-Safe Claims & Verified Invariants

When defending FormaCV in technical interviews, students must adhere to these verified invariants:

1. **Database Schema Count**: Exactly 13 application domain tables + 1 Alembic tracker table = 14 tables total.
2. **PostgreSQL RLS vs Backend Role**: The backend connects as database owner (`postgres`) which has `BYPASSRLS`. Therefore, FastAPI query scoping (`filter_by(user_id=...)`) is the primary gate, and RLS protects direct client PostgREST access.
3. **PDF Page Compliance**: PDF rendering applies a 3-tier progressive compression heuristic to fit within standard A4 height ($777.89\text{ pt}$). It returns actual page count without throwing exceptions on extreme overflows, and throws `ValueError` on prohibited terms (`"mechanical"`).
4. **Test Suite Counts**: 163 total collected tests across repository (64 in `tests/`, 99 in `backend/tests/`). 161 pass, and 2 fail in legacy JD tests due to intentional React 18 expansion hardening.
5. **AI Cascade Integration**: The 6-tier AI provider cascade is directly invoked by the live deployed FastAPI resume generation service.

---

## 6. Content Quality Standards & Module Structure

Every lesson in the FormaCV Technical Academy must follow the standard 9-section structure:
1. **Core Concept Definition**: Clear, unambiguous technical definition.
2. **Why It Matters**: Engineering implications at scale and business impact.
3. **Architecture Diagram / Visual**: Mermaid diagram or structural schema.
4. **Code Implementation**: Real Python/TypeScript/SQL source snippet.
5. **Execution Trace**: Step-by-step request or data flow lifecycle.
6. **FormaCV Production Connection**: Exact file paths, line references, and architectural role.
7. **Common Engineering Mistakes**: Subtle anti-patterns, traps, and misconceptions.
8. **Senior Technical Interview Defense**: Actual interview questions with model answers.
9. **Active Recall / Self-Test**: 3-5 flashcard check questions.

---

## 7. Academy Software Architecture

The Academy web interface is built as a self-contained, standalone web application located in `academy/`:
- **Zero External Dependencies**: Pure vanilla JavaScript, modern CSS design tokens, and modular HTML.
- **Local Persistence**: Tracks lesson completion (`Read`), mastery (`Mastered`), bookmarks, and weak areas in browser `localStorage`.
- **Interactive Tools**: Full curriculum sidebar, instant search, random interview question drawer, project explorer, and mock interview defense simulator.
- **Strict Boundary**: Zero runtime dependencies on the existing resume builder backend or database.
