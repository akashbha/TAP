# TAP — Master Audit Report

**Audit Date:** 2026-12-14  
**Repository:** `https://github.com/akashbha/TAP` (`main`, commit `776a07eb5e703c59eb4459ec3861b896da86a047`)  
**Live Deployment:** `https://tap-training-portal.onrender.com/`  
**Scope:** Complete evidence-based codebase, database, video storage, AI, security, UI/UX, deployment, and functional audit (non-destructive; no application source code modified).

---

## 1. Project Overview

### 1.1 Project Purpose & Business Problem
**Training Analytics Portal (TAP)** is a full-stack web application built to track IT employee training sessions, assessment outcomes (scores, error counts, elapsed seconds), video lesson completion, attendance, and cohort/individual progress.

- **Original Client Problem Statement:**  
  *"A small web app that stores trainee session results, such as scores, errors and time, and shows progress charts per trainee and per batch. It tests backend basics, databases and dashboard design."*
- **Target Users:**
  1. **Administrators (`admin`)**: Manage users, staff/cohort invitations, batches, course/batch assignments, system settings, audit logs, and organization-wide analytics/CSV exports.
  2. **Trainers (`trainer`)**: Author courses/modules/lessons/assessments/assignments, schedule live training sessions, mark attendance, post batch announcements, assign/resolve learning plans, grade submissions, and monitor trainee performance.
  3. **Trainees (`trainee`)**: Watch course videos with captions, take timed assessments, submit practical assignments, track personal progress/streaks/weekly goals, use the in-lesson AI Study Tutor, participate in lesson Q&A and batch/direct messaging, and earn completion certificates.

### 1.2 Real-World Use Cases
1. Onboarding IT cohorts (e.g., Docker, Kubernetes, SQL, DSA, OS) into structured batches with scheduled live sessions and attendance tracking.
2. Measuring trainee readiness via server-graded assessments (capturing score %, error count, and elapsed time) and first-to-latest attempt improvement.
3. Enforcing genuine video consumption (forward-only watch frontier, tab-switch pause, server-side speed cap) before unlocking subsequent lessons and certificates.
4. Providing in-lesson AI study assistance (explanations, practice quizzes, architecture diagrams) and threaded Q&A between trainees and trainers.

### 1.3 How the Project Satisfies Original Client Requirements
| Client Requirement | Implementation in TAP | Status |
|---|---|---|
| Store trainee session results | `attempts` (`score`, `errors`, `seconds`, `started_at`, `submitted_at`, `answers_json`), `training_sessions`, `attendance`, `focus_sessions` in `server/schema.sql` | **Satisfied** |
| Track scores, errors, and time | Server-side grading in `server/api.mjs:517-522` computes `score` (0–100), `errors` (`total - correct`), and `seconds` (`now - started_at`); trainee-forged scores are rejected | **Satisfied** |
| Progress charts per trainee and per batch | `src/BatchOverview.jsx`, `src/LearnerProgress.jsx`, `src/AnalyticsChart.jsx`, `src/MonthlyProgress.jsx` backed by `server/service.mjs`, `server/analytics.mjs`, `shared/quiz-results.mjs` | **Satisfied** |
| Backend basics, databases, dashboard design | Node.js HTTP server (`server/index.mjs`), SQLite (`node:sqlite` in `server/db.mjs`), role-scoped REST + SSE (`server/api.mjs`, `server/realtime.mjs`), React 19 dashboards | **Satisfied** |

### 1.4 Features Developed Beyond Original Requirements
- **Real-Time Sync (SSE):** `server/realtime.mjs` + `src/realtime.js` push live updates for workspace changes, Q&A discussions, messaging, study tools, and session revocation.
- **Transactional Auth & Invitations:** Self-registration, email verification (`auth_tokens`), self-service password reset, admin staff/cohort invitations (`invitations`), and multi-provider mailer (`smtp`, `resend`, `ses`, `outbox` in `server/mailer.mjs`).
- **Protected Video & R2 Delivery:** Private `/api/media/:id` HTTP Range streaming (`server/media.mjs`), `.srt`→`.vtt` caption conversion, Cloudflare R2 catalog linking (`server/r2-catalog.json`), and anti-skip watch enforcement (`src/useLessonWatch.js`).
- **AI Learning Tools:** Multi-provider (`Gemini` multi-key/model failover → `Groq` → `Ollama` → rule-based fallback) in-lesson Study Tutor (`server/lesson-tutor.mjs`), Ask TAP chatbot (`server/lesson-answer.mjs`), and Practical Debrief (`server/debrief.mjs`).
- **Practical & Spatial Labs:** 3D print preparation simulator (`src/PrintStudio.jsx`, `server/practical.mjs`), 9×9 voxel support-placement lab (`src/SpatialLab.jsx`, `server/spatial.mjs`), and logistic regression readiness predictor (`server/practice-model.mjs`).
- **Engagement & Compliance:** Focus timer (`src/FocusTimer.jsx`), weekly goals, daily streaks, leaderboards, `.ics` calendar export, Web Push (`server/push.mjs`), verifiable HTML certificates, CSV exports with formula-injection protection, and PWA manifest/service worker.

### 1.5 Current Development & Deployment Status
- **Development Status:** Feature-rich v1.4.0 codebase with 79/79 passing unit/API tests (`npm test`), 5/5 passing Playwright E2E tests (`npm run test:e2e`), and clean Vite production build (`npm run build`).
- **Deployment Status:** Live at `https://tap-training-portal.onrender.com/` on **Render Free Tier** (`render.yaml:5`), paired with **Cloudflare R2** (`pub-0ba9841285ff4a6e9e663febfd599df6.r2.dev`) for DevOps course videos and subtitles.
- **Critical Production Caveats:**
  1. **Ephemeral SQLite Database on Render:** `render.yaml` has no persistent disk and uses local SQLite (`data/learnspace.db`), so **all runtime user/progress data is wiped on every Render restart, sleep-wake cycle, or redeploy**.
  2. **Demo Mode Disabled on Render:** `server/index.mjs:71` disables `demoMode` whenever `NODE_ENV === 'production'`, hiding demo quick-fill buttons on `/login` and skipping the 3 CS tracks (`importTracks`), even though `render.yaml:7` passes `--demo` and seeds demo users into the DB.
  3. **Email Delivery Unconfigured on Render:** `/api/public-config` reports `emailConfigured: false`, `emailProvider: "outbox"`, so verification/reset/invite emails are only logged internally on Render.

---

## 2. Complete Technology Stack

| Layer | Technology & Version (`package.json` / Runtime) | Role & Why Used |
|---|---|---|
| **Runtime** | Node.js `>=24.0.0` (verified `v24.21.0` locally; `"24"` in `render.yaml`) | Native ESM, built-in `node:sqlite`, `node:test`, `node:crypto`, zero-dependency HTTP server |
| **Frontend Framework** | React `19.2.8` + `react-dom` `19.2.8` | Component-based SPA for public landing, auth, and 3 role-based portals |
| **Build Tool** | Vite `6.4.6` + `@vitejs/plugin-react` `5.2.0` | Fast HMR dev middleware (`server/index.mjs:85`) and production bundle (`dist/client`) |
| **Styling** | Vanilla CSS (`src/*.css`) with CSS custom properties (`theme.css`, `theme-aliases.css`) | Zero-runtime theme switching (`light`/`dark`), responsive layouts, editorial typography |
| **Animations** | `motion` `12.43.0` (`MotionConfig reducedMotion="user"`) | Accessible micro-interactions and transitions respecting `prefers-reduced-motion` |
| **Charts & Visualization** | `recharts` `3.10.1` + custom SVG (`ArchitectureDiagram.jsx`, `TrainingPreview.jsx`) | Score trend line charts with accessible HTML `<table>` fallback |
| **Icons & QR** | `lucide-react` `0.546.0`, `qrcode` `^1.5.4` | UI iconography and verifiable QR codes on Readiness Passports |
| **Backend Server** | Custom `node:http` server (`server/index.mjs`) | Single-process API, static asset server, CSP headers, SSE hub, and HTTP Range media streamer |
| **Database** | Built-in `node:sqlite` (`DatabaseSync`, WAL mode) | Zero-config relational storage (`server/schema.sql`, `practical.sql`, `lab-schema.sql`) |
| **Authentication** | Custom `scrypt` (`node:crypto`) + HTTP-only `SameSite=Strict` cookies + CSRF token | Password hashing, session persistence, CSRF & Origin validation, SQLite rate limiting |
| **Real-Time** | Server-Sent Events (`EventSource` / `server/realtime.mjs`) + `web-push` `^4.0.0` | Live Q&A, chat, workspace refresh, and browser push notifications |
| **Video & Storage** | Cloudflare R2 public bucket + local `media_assets` Range streaming (`server/media.mjs`) | Zero-egress cloud MP4/VTT hosting for production; local disk fallback for dev |
| **AI Integrations** | Google Gemini REST API (`gemini-2.5-flash`, etc.), Groq (`llama-3.1-8b-instant`), Ollama (`llama3.2`), local logistic regression (`practice-model.mjs`) | Lesson tutor, practice quizzes, diagrams, Ask TAP, and practical debrief with deterministic fallbacks |
| **Email Services** | Custom `server/mailer.mjs` (SMTP TLS/STARTTLS, Resend HTTP, AWS SES v2 SigV4, Outbox) | Email verification, password reset, and staff/cohort invitations without heavy SDKs |
| **Testing** | `node:test` (79 unit/API tests) + `@playwright/test` `^1.66.0` (5 E2E specs) | Isolated backend, security, AI, media, and headless Chromium regression verification |
| **CI/CD & Hosting** | GitHub Actions (`.github/workflows/verify.yml`) + Render (`render.yaml`) + Cloudflare Worker (`worker/index.js`) | Automated build/test/E2E on push; free-tier web service deployment |

### Unused Dependencies & Unnecessary Complexity
- **`package.json` dependencies:** No package is completely unused across the entire repository (`web-push` is used in `server/push.mjs`; all other dependencies are used in `src/` or `vite.config.mjs`).
- **Minor dead imports/files:**
  - `src/TraineePortal.jsx:5` imports `recharts` without using it.
  - `src/LandingPage.jsx:7` imports `Play` from `lucide-react` without using it.
  - `src/LearningJourney.jsx` is never imported anywhere.
  - `src/PublicTools.jsx` exports unused `LandingLab` (L4–9) and `PublicSections` (L10–13).
  - `server/grading.mjs` is never imported (`api.mjs` grades inline at L519–521).
- **Unnecessary Complexity for Client Problem Statement:** The 3D-printing Practical Lab (`PrintStudio.jsx`, `SpatialLab.jsx`, `lab-insights.mjs`, `practice-model.mjs`) adds 12+ database tables and specialized UI unrelated to IT employee training analytics.

---

## 3. Project Readiness Assessment (Section 16)

### 3.1 Scoring Methodology
Each area is evaluated strictly on observed code, executed local tests (79/79 unit/API, 5/5 E2E), production build output, and non-destructive live Render checks (`GET /api/health`, `GET /`, `GET /api/discovery`, `GET /api/public-config`, `HEAD` R2 video). Areas not exercised live (e.g., authenticated writes on production) are marked as requiring manual verification.

| Dimension | Evidence-Based Assessment | Rating |
|---|---|---|
| **Frontend Completeness** | All 3 portals, auth screens, charts, Q&A, chat, and landing page implemented; minor missing course-module edit UI and dead exports | **High (Verified locally & E2E)** |
| **Backend Completeness** | Comprehensive REST + SSE API, strict role/scope enforcement, server-side grading, CSV exports | **High (Verified by 79 tests)** |
| **Database Reliability** | Solid SQLite schema/constraints locally; **critically non-persistent on Render Free Tier** (ephemeral disk) | **Low in Prod / High Locally** |
| **Authentication Readiness** | Strong `scrypt`, CSRF, rate limits, reset/verify/invite flows; `demoMode` hidden on Render & `emailProvider=outbox` | **Medium-High (Needs email & demo flag decision)** |
| **Video Functionality** | 121 R2 MP4/VTT lessons stream with `Accept-Ranges: bytes` (`200`); 26 local lessons (modules 19–20) missing from `r2-catalog.json`; R2 captions not available to server AI tutor | **Medium-High** |
| **Analytics Correctness** | Scores, errors, time, completion, attendance, and trends match SQLite records (verified by `tests/analytics.test.mjs` + Flow 5 test) | **High (Verified)** |
| **AI Functionality** | Multi-key Gemini + Groq + Ollama + deterministic fallback verified locally; live Render Gemini keys cannot be verified without authenticated POST | **High (Locally Verified)** |
| **Deployment Stability** | Live on Render Free Tier (`200 OK`), cold-start delay (~18s observed on `/api/health`), ephemeral DB | **Medium (Cold start + DB wipe risk)** |
| **UI/UX Quality** | Cohesive warm ivory/charcoal editorial design, light/dark toggle, accessible forms, zero CSP/console errors in E2E | **High (Verified)** |
| **Demonstration Readiness** | Ready for controlled live walkthrough **only if** demo accounts/email expectations are clear and data loss on sleep/redeploy is understood | **Conditional** |

### 3.2 Direct Answers to Key Questions

1. **Is the deployed application ready to share with my senior?**  
   **Conditionally Yes — for a feature/UI review, NOT for persistent production use.** The site loads cleanly (`200 OK`), CSP/assets are clean, and R2 videos are reachable. However, your senior should be informed that Render's free tier wipes SQLite data on restart/sleep and that `demoMode` quick-login buttons are hidden because `NODE_ENV=production` (`server/index.mjs:71`).
2. **Is the application ready for a client demonstration?**  
   **Yes, with preparation.** Before presenting, wake the Render instance 1 minute early (to avoid the ~18s free-tier cold start), and either pre-register a trainee or sign in manually with seeded credentials since demo quick-fill buttons are disabled in production mode.
3. **Does it satisfy the original client problem statement?**  
   **Yes, completely.** It stores trainee assessment scores, error counts, and elapsed seconds on the server (`server/api.mjs:520-521`), persists training sessions and attendance, and renders per-trainee and per-batch progress charts (`src/BatchOverview.jsx`, `src/LearnerProgress.jsx`, `src/AnalyticsChart.jsx`).
4. **Will existing user data survive redeployment?**  
   **No.** `render.yaml` provisions a free web service with no persistent disk, and `server/db.mjs:6` writes SQLite to `./data/learnspace.db` on Render's ephemeral container filesystem. Every deploy, restart, or container replacement resets the DB to `seed.mjs --demo` + `r2-catalog.json`.
5. **Will videos work when my laptop is switched off?**  
   **Yes, for the 121 lessons in `server/r2-catalog.json`** (verified via `HEAD` to `pub-0ba9841285ff4a6e9e663febfd599df6.r2.dev`, `200 OK`, `Accept-Ranges: bytes`), plus the 32 fixture lessons (`interactive-examples.mdn.mozilla.net`). **No** for any `LOCAL_COURSE_ROOT` (`C:\Docker Course`) local-only lessons (e.g., the 26 lessons from modules 19–20 not in `r2-catalog.json`).
6. **Are all three roles fully functional?**  
   **Yes, for core workflows.** Admin, Trainer, and Trainee dashboards, permissions, and REST/SSE endpoints are all implemented and verified by `tests/workflow.test.mjs`, `tests/api.test.mjs`, and `tests-e2e/app.spec.mjs`. Minor authoring gaps exist (cannot add/delete modules/lessons on an existing course or edit/delete assessments in `StaffPortal.jsx`).
7. **Which features are only UI implementations?**  
   **None of the core TAP features are pure UI mocks.** All dashboards, charts, assessments, Q&A, chat, focus timer, and certificates are API-backed. Only the landing-page `TrainingPreview.jsx` ("Docker fundamentals" 60%/90%) is explicitly marked as an illustrative *"Sample assessment"* preview.
8. **Which features depend on external services?**  
   - **Cloudflare R2:** 121 DevOps MP4 videos & `.vtt` subtitles (`R2_PUBLIC_URL`).
   - **Gemini / Groq APIs:** Live LLM responses for Study Tutor, Ask TAP, Quiz/Diagram generation, and Debrief (gracefully fall back to deterministic local guide if unavailable).
   - **SMTP / Resend / AWS SES:** Real email delivery (currently `outbox` on Render).
   - **MDN / YouTube (`youtube-nocookie.com`):** Fixture sample MP4 and optional CS track external embeds.
9. **What could fail during a live demonstration?**  
   - **15–30s Render free-tier cold start** if the app has been idle.
   - **Missing demo quick-login buttons** on `/login` (`demoMode: false` when `NODE_ENV=production`).
   - **Email verification / forgot-password email delivery** (emails are not actually sent on Render because `emailProvider` is `outbox`).
   - **AI Tutor caption context on R2 courses** (server-side AI reads `media_assets.subtitle_path`, which is `null` for R2 courses, so AI answers rely on lesson notes/title rather than video transcripts).
   - **Data reset** if Render restarts mid-session or between demo days.
10. **What are the minimum fixes required before sharing?**  
    1. Attach persistent database storage (e.g., free Neon/Supabase Postgres migration, or Render paid disk — note SQLite on Render requires a disk or external DB/Turso) if user data must survive restarts.
    2. Configure `RESEND_API_KEY` or `SMTP_*` env vars on Render if live email verification/password reset will be demonstrated.
    3. Decide whether `demoMode` should be explicitly controllable via an env var (e.g. `DEMO_MODE=true`) if you want one-click demo logins visible in production.
    4. Fix `server/calendar.mjs:10` relative URL crash on `.ics` export and add null-guard in `src/TraineePortal.jsx:76`.
