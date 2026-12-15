# TAP — Complete Project Analysis (Consolidated Technical Audit)

**Audit Date:** 2026-12-14  
**Repository URL:** `https://github.com/akashbha/TAP`  
**Current Branch:** `main`  
**Current Commit Hash:** `776a07eb5e703c59eb4459ec3861b896da86a047`  
**Live Deployment URL:** `https://tap-training-portal.onrender.com/`  
**Source Files Inspected:** All backend modules (`server/*.mjs`, `server/*.sql`, `server/r2-catalog.json`), shared modules (`shared/*.mjs`), frontend components/styles (`src/*.jsx`, `src/*.js`, `src/*.css`), entry/public files (`index.html`, `public/*`), tests (`tests/*.test.mjs`, `tests-e2e/*.mjs`), and config/CI/deployment files (`package.json`, `render.yaml`, `.env.example`, `.github/workflows/verify.yml`, `vite.config.mjs`, `playwright.config.mjs`).  
**Tests Executed:** `npm test` (79 tests across 23 files), `npm run test:e2e` (5 Playwright specs), `npm run build` (Vite + Sites build), isolated `tmpdir()` server-restart persistence check, and non-destructive live HTTP checks (`/api/health`, `/`, `/api/discovery`, `/api/public-config`, R2 `HEAD`).  
**Tests Passed:** 79/79 unit/API tests, 5/5 Playwright E2E tests, production build (`16.07s`), isolated local restart persistence test, and 5/5 live read-only HTTP checks.  
**Tests Failed:** 0  
**Tests Blocked / Not Executed Live:** Live authenticated writes/AI calls on `https://tap-training-portal.onrender.com/` (blocked by non-destructive production rule), Render Dashboard inspection (env var values, container logs), browser `<video>` tab-switch E2E test (verified via API tests + code inspection).  
**Features Verified:** Public landing & theme toggle, trainee registration/verification/reset/invitations, role-based dashboards (Admin/Trainer/Trainee), server-side assessment grading (score/errors/seconds), batch & individual analytics, CSV export, SSE live Q&A & chat, Focus Timer, SQLite rate limiting, Range media streaming, and R2 video reachability (`200 OK`, `Accept-Ranges: bytes`).  
**Features Not Verified End-to-End:** Live Render Gemini API key quota/responses, real SMTP/Resend/SES delivery on Render, browser-level `<video>` tab-switch auto-pause in headless Chromium, and Render container sleep-wake data survival.  
**Critical Issues (P0):** 1 (`BUG-01`: Ephemeral SQLite DB on Render Free Tier wipes runtime data on sleep/redeploy).  
**High-Priority Issues (P1):** 5 (`BUG-02` `demoMode` disabled by `NODE_ENV=production`, `BUG-03` 26 local DevOps lessons omitted from `r2-catalog.json`, `BUG-04` R2 courses lack local `media_assets` captions for AI tutor, `BUG-05` `.ics` relative URL crash, `BUG-06` email unconfigured on Render `outbox`).  
**Overall Readiness Verdict:** **Conditionally Ready for Controlled Demo / Senior Review; NOT Ready for Persistent Production Without External DB.** Satisfies the original client problem statement cleanly in code and local tests, but requires DB persistence + env configuration decisions before real client rollout.

---

## 1. Project Overview & Tech Stack

**Client Problem Statement:** *"A small web app that stores trainee session results, such as scores, errors and time, and shows progress charts per trainee and per batch. It tests backend basics, databases and dashboard design."*

TAP satisfies every requirement and adds real-time SSE, email verification/invitations, R2 video delivery with anti-skip tracking, AI Study Tutor, Q&A, messaging, and practical labs.

| Layer | Technology & Version | Role |
|---|---|---|
| **Frontend** | React `19.2.8`, Vite `6.4.6`, Vanilla CSS, `motion` `12.43.0`, `recharts` `3.10.1`, `lucide-react` `0.546.0`, `qrcode` `1.5.4` | SPA for public landing, auth, and Admin/Trainer/Trainee portals |
| **Backend** | Node.js `>=24.0.0` (`v24.21.0`), custom `node:http` (`server/index.mjs`, `server/api.mjs`) | REST API, static/CSP server, SSE hub, HTTP Range media streamer |
| **Database** | Built-in `node:sqlite` (`DatabaseSync`, WAL mode, `foreign_keys=ON`) | 42 tables across `schema.sql`, `practical.sql`, `lab-schema.sql` |
| **Auth & Security** | `node:crypto` `scrypt` + `HttpOnly SameSite=Strict` cookies + CSRF token + SQLite `rate_limits` | Password hashing, session persistence, CSRF/Origin checks, brute-force lockouts |
| **Video & Storage** | Cloudflare R2 (`pub-0ba9841285ff4a6e9e663febfd599df6.r2.dev`) + local `media_assets` | 121 R2 MP4/VTT lessons in prod; local `C:\Docker Course` Range streaming in dev |
| **AI & Email** | Gemini (`gemini-2.5-flash`), Groq (`llama-3.1-8b-instant`), Ollama (`llama3.2`), custom `mailer.mjs` (SMTP/Resend/SES/Outbox) | Multi-key/provider cascade with deterministic fallbacks |
| **Testing & Hosting** | `node:test` (79 tests), `@playwright/test` `1.66.0` (5 E2E), GitHub Actions, Render Free Tier | Automated CI + free-tier hosting |

---

## 2. System Architecture & Key Diagrams

```mermaid
flowchart LR
  Browser["React 19 SPA"] -->|HTTPS + X-CSRF-Token| Node["Node.js HTTP Server (server/index.mjs)"]
  Browser -->|EventSource SSE| SSE["Realtime Hub (server/realtime.mjs)"]
  Browser -->|MP4 + VTT Range| R2["Cloudflare R2 Bucket"]
  Node --> API["REST Router & Auth (server/api.mjs)"]
  API --> DB[("SQLite (node:sqlite WAL)")]
  API --> AI["AI Cascade (Gemini -> Groq -> Ollama -> Fallback)"]
  API --> Mail["Mailer (SMTP / Resend / SES / Outbox)"]
```

```mermaid
flowchart TD
  Start["Trainee POST /api/assessments/:id/start"] --> InsertA["Create open attempt (no answer keys sent)"]
  InsertA --> Submit["Trainee POST /api/attempts/:id/submit {answers}"]
  Submit --> Grade["Server grades: score = round(correct/total*10000)/100, errors = total-correct, seconds = now-started_at"]
  Grade --> Analytics["service.mjs + analytics.mjs + quiz-results.mjs"]
  Analytics --> Charts["BatchOverview.jsx, LearnerProgress.jsx, AnalyticsChart.jsx, CSV Export"]
```

---

## 3. Video Courses & Storage Audit

- **Local Disk (`C:\Docker Course`, `docs/local-course-catalog.json`):** 4 DevOps courses, **20 modules, 147 lessons** (147 MP4s + 147 SRTs). Local streaming (`server/media.mjs`) supports `206 Partial Content` byte ranges, `courseAccess` auth checks, pure-JS `mp4-duration.mjs` verification, and `.srt` → `WEBVTT` conversion.
- **Cloudflare R2 (`server/r2-catalog.json`, `render.yaml:19`):** 4 DevOps courses, **18 modules, 121 lessons** (121 MP4s + 121 VTTs). Live R2 `HEAD` returned `200 OK`, `Accept-Ranges: bytes`. **26 lessons (Modules 19–20) are missing from `r2-catalog.json`.**
- **Anti-Skip & Completion (`src/useLessonWatch.js`, `server/media.mjs:21`, `server/api.mjs:484`):** Blocks seeking past `frontier`, pauses on tab switch (`visibilitychange`), caps server watch advance at `2x` elapsed time (`<=40s`), and blocks `POST /api/lessons/:id/complete` until `frontier >= duration - 0.05`.
- **Subtitles & AI Gap:** Importing R2 links deletes `media_assets` rows (`import-courses.mjs:84`), so server-side AI (`lesson-tutor.mjs:248`) gets **no video captions** for R2-hosted courses.

---

## 4. Database & Production Persistence Audit

- **Local Persistence:** Verified (`FLOW_12_RESTART_PERSISTENCE=PASS`, `tests/api.test.mjs`, `tests/rate-limit.test.mjs`).
- **Render Production Persistence:** **CRITICAL GAP (`BUG-01`).** `render.yaml` uses `plan: free` with no persistent disk, and `server/db.mjs:6` writes to `./data/learnspace.db` inside the ephemeral container. **Every Render deploy or container spin-down wipes all runtime user registrations, attempts, completions, messages, and Q&A threads**, resetting to `seed.mjs --demo` + `r2-catalog.json`.
- **Simplest $0 Fix:** Migrate `server/db.mjs` to free-tier **Neon PostgreSQL**, **Supabase Postgres**, or **Turso (libSQL)**.

---

## 5. Training Analytics Verification

All dashboard metrics are calculated from real SQLite records on the backend:
- **Assessment Score / Errors / Time (`api.mjs:520-521`):** `score = Math.round(correct / qs.length * 10000) / 100`, `errors = qs.length - correct`, `seconds = Math.max(1, Math.round((now - started_at) / 1000))`.
- **Completion (`analytics.mjs`, `service.mjs:129`):** Lesson-weighted `completedLessons / totalLessons` across assigned published courses.
- **First-to-Latest Improvement (`shared/quiz-results.mjs:2-36`):** Compares earliest vs most recent submitted attempt per `(userId, assessmentId)`.
- **Batch Average & Trend (`service.mjs:133-135`):** Batch-scoped mean score + daily UTC `YYYY-MM-DD` score trend.
- **Attendance (`training-data.mjs:15-17`):** `(present + late) / (non-excused)` percentage.
- **Inconsistency (`BUG-10`):** `study.mjs` computes streaks in UTC (`completions ∪ attempts`) and `study_certificates`, whereas `learning-tools.mjs` computes streaks in IST (`+330m`, `completions ∪ spatial_runs`) and `certificates` (with `video_coverage`).

---

## 6. AI, Security & Deployment Findings

- **AI Cascade (`lesson-tutor.mjs`, `lesson-answer.mjs`):** Multi-key Gemini (`gemini-2.5-flash` + fallbacks) → Groq (`llama-3.1-8b-instant`) → Ollama (`llama3.2`) → deterministic rule-based fallback. `debrief.mjs` uses Gemini only (`503` on failure).
- **Security:** `scrypt` + `timingSafeEqual`, `HttpOnly; SameSite=Strict; Secure` cookies, CSRF + Origin + `Sec-Fetch-Site` checks, SQLite-backed `rate_limits`, parameterized SQL, strict CSP with self-hosted fonts, magic-byte avatar validation, and CSV formula sanitization.
- **Live Render Check (`https://tap-training-portal.onrender.com/`):**
  - `GET /api/health` → `200 OK` (~18s cold start, `uptimeSeconds: 3`).
  - `GET /api/discovery` → `200 OK` (7 courses, 1 batch).
  - `GET /api/public-config` → `{"demoMode":false,"emailConfigured":false,"emailProvider":"outbox","requireVerifiedEmail":false}`.
  - **Finding (`BUG-02`):** `server/index.mjs:71` disables `demoMode` when `NODE_ENV === 'production'`, hiding `/login` demo quick-fill buttons and skipping CS tracks on Render despite `--demo` in `render.yaml:7`.

---

## 7. Prioritized Bug & Issue Summary

- **P0 – Critical:**
  - `BUG-01`: Ephemeral SQLite DB on Render Free Tier (`render.yaml:5`, `server/db.mjs:6`).
- **P1 – High:**
  - `BUG-02`: `demoMode` forced `false` in `NODE_ENV=production` (`server/index.mjs:71`).
  - `BUG-03`: 26 DevOps lessons (Modules 19–20) missing from `server/r2-catalog.json`.
  - `BUG-04`: AI Study Tutor lacks captions for R2 courses (`import-courses.mjs:84`, `lesson-tutor.mjs:248`).
  - `BUG-05`: `server/calendar.mjs:10` throws `500` on relative `location_url`.
  - `BUG-06`: Email provider is `outbox` on Render (`render.yaml`).
- **P2 – Medium:**
  - `BUG-07`: No UI to add/delete modules/lessons on existing courses or edit/delete assessments (`StaffPortal.jsx:66-67, 100`).
  - `BUG-08`: Missing null guard in `src/TraineePortal.jsx:76`.
  - `BUG-09`: `PUT /api/messaging/pin` lacks `integer()` validation and unpin ownership check (`messaging.mjs:47-52`).
  - `BUG-10`: Duplicate certificate/streak/leaderboard logic (`study.mjs` vs `learning-tools.mjs`).
  - `BUG-11`: R2 `pub-*.r2.dev` video URLs are unauthenticated.
- **P3 – Low:**
  - `BUG-12`: Unused code (`server/grading.mjs`, `src/LearningJourney.jsx`, `LandingLab`, `PublicSections`, `TrendChart`, unused imports), `StudyStudio.jsx` initial loading state, `theme.css:2` `min-width: 360px`, `Certificate` back link.

---

## 8. Companion Audit Reports in `audit-reports/`

1. `TAP_MASTER_AUDIT_REPORT.md` — Project overview, tech stack, and readiness Q&A
2. `TAP_FEATURE_STATUS.md` — Complete module-by-module feature status matrix
3. `TAP_SYSTEM_ARCHITECTURE.md` — Directory tree, startup sequence, and 12 Mermaid diagrams
4. `TAP_DATABASE_AUDIT.md` — Video storage, 42-table SQLite schema, ER diagram, and analytics formulas
5. `TAP_API_DOCUMENTATION.md` — Complete REST & SSE endpoint reference
6. `TAP_DEPLOYMENT_AUDIT.md` — AI cascade, defensive security review, and Render/R2 deployment audit
7. `TAP_TEST_RESULTS.md` — Automated test results and FLOW 1–12 verification matrix
8. `TAP_BUG_TRACKER.md` — UI/UX audit and P0–P3 issue tracker
9. `TAP_RECOMMENDATIONS.md` — Zero-cost prioritized remediation roadmap
10. `TAP_COMPLETE_PROJECT_ANALYSIS.md` — This consolidated report
