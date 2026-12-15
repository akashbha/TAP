# TAP — Training Analytics Portal

**Repository:** https://github.com/akashbha/TAP  
**Live Demonstration Deployment:** https://tap-training-portal.onrender.com/

---

## 1. Project Overview

**TAP (Training Analytics Portal)** is a full-stack web application built to organize cohort-based employee training, deliver video lessons and assessments, and visualize measurable learning outcomes across individuals and batches.

*Note on Demonstration Access:* When `DEMO_MODE=true` is enabled on a `--demo`-seeded database, the `/login` page provides one-click demonstration role selectors (Trainee, Trainer, Admin) for evaluation. No passwords, API keys, or secrets are stored in this documentation.

---

## 2. Client Problem Statement

> *"A small web app that stores trainee session results, such as scores, errors and time, and shows progress charts per trainee and per batch. It tests backend basics, databases and dashboard design."*

TAP satisfies this core brief and extends it into an end-to-end learning workspace with server-side grading, role-scoped dashboards, cohort scheduling, video playback enforcement, AI-assisted study tools, and verifiable completion certificates.

---

## 3. Live Deployment Link

- **Web Application:** https://tap-training-portal.onrender.com/
- **Health Endpoint:** `GET /api/health`
- **Public Runtime Config:** `GET /api/public-config`

---

## 4. Key Features

### Implemented Features
- **Public Landing & Catalog:** Responsive editorial landing page (`FolioHero`, `FolioJourney`), Light/Dark theme persistence (`data-theme`), course category filter, upcoming batch seat requests, interactive touch/hover card (`Tap to explore` / `Hover to uncover`), FAQ accordion, and `Ask TAP` assistant.
- **Authentication & Access Control:** Session cookies (`HttpOnly`, `SameSite=Strict`), CSRF token verification, Scrypt password hashing (`N=16384`, `r=8`, `p=1`, 16-byte random salt, timing-safe comparison), rate limiting, role-based access enforcement (`admin`, `trainer`, `trainee`), trainee self-registration, password reset, email verification links, and admin cohort invitations.
- **Server-Graded Assessments & Analytics:** Records exact percentage score, correct/incorrect answer counts, error counts, and elapsed seconds per attempt; renders per-trainee and batch progress charts (`Recharts`), chronological daily UTC trends, attempt comparisons, and scoped CSV exports.
- **Video Courses & Watch Enforcement:** Streams remote Cloudflare R2 MP4 courses or local library MP4 assets with WebVTT subtitles, HTTP byte-range (`206`) requests, `visibilitychange` pause/resume, forward-seek clamping past watched frontier, saved playback position recovery, and server-side completion gating (`409` if unwatched).
- **Real-Time Collaboration & Study Tools:** Server-Sent Events (`SSE`) for live batch/course Q&A, private trainer-trainee messaging, focus timer, daily UTC streaks, cohort leaderboard, practical labs, `.ics` calendar export, and printable/verifiable certificates (`/?certificate=<code>`).
- **Multi-Provider AI Tutoring:** In-lesson `LessonTutor` (Explain Simply, Real-Life Example, Breakdown, Quiz, Diagram) and `Ask TAP` supporting Gemini failover (`GEMINI_API_KEY` / `GEMINI_API_KEY_2`), Groq, Ollama, and deterministic offline fallbacks.

### Planned Production Enhancements (Not Yet Implemented)
- Migration from container-local SQLite (`node:sqlite`) to managed PostgreSQL (Neon / Supabase) or attached persistent storage.
- Automated scheduled database backups and external cloud log aggregation.
- Production email domain authentication (SPF/DKIM/DMARC) with a dedicated transactional email provider (`Resend` or `AWS SES`) instead of demonstration webhook delivery.

---

## 5. Admin, Trainer & Trainee Responsibilities

| Role | Primary Responsibilities in TAP |
| :--- | :--- |
| **Administrator (`admin`)** | Manage user accounts and activation status, send role/cohort email invitations, create/edit batches, enroll/remove trainees, assign courses to batches, review platform-wide analytics/CSV reports, and inspect activity audit logs. |
| **Trainer (`trainer`)** | Author and publish courses, modules, lessons, assessments, and practical assignments; grade submissions with written feedback; schedule live batch sessions and record attendance; assign/review targeted learning plans; monitor cohort analytics and message learners. |
| **Trainee (`trainee`)** | Browse upcoming batches and request seats, watch enrolled video lessons, use the in-lesson AI Study Tutor and lesson notes, submit assessments and practical assignments, track personal analytics/streaks/leaderboard, message trainers, and download/verify completion certificates. |

---

## 6. Technology Stack

| Layer | Technology / Library | Version / Runtime | Purpose |
| :--- | :--- | :--- | :--- |
| **Frontend UI** | React, Lucide Icons, Motion | React `19.2.8`, `lucide-react` `0.546.0`, `motion` `12.43.0` | Component UI, accessible icons, scroll/entrance animations |
| **Charts & QR** | Recharts, `qrcode` | `recharts` `3.10.1`, `qrcode` `^1.5.4` | Progress trend visualizations and certificate verification QR codes |
| **Build Tool** | Vite, `@vitejs/plugin-react` | Vite `6.4.6` | Frontend bundling and production asset output |
| **Backend Server** | Node.js HTTP + ESM | Node `>= 24.0.0` (`v24.21.0`) | Zero-framework REST API, CSP headers, SSE hub, media streaming |
| **Database** | Built-in `node:sqlite` | `DatabaseSync` (WAL mode) | Relational storage for users, sessions, courses, attempts, logs |
| **Video & Storage** | Cloudflare R2 / Local FS | HTTP `206` Byte Ranges + WebVTT | MP4 video streaming and subtitle delivery |
| **AI Providers** | Gemini, Groq, Ollama | REST API adapters + local fallback | Course-grounded tutoring and Q&A |
| **Email Transport** | Webhook / SMTP / Resend / SES | Custom Node mailer | Verification, password reset, and cohort invitations |
| **Testing** | Node Test Runner, Playwright | `node --test`, `@playwright/test` `^1.66.0` | API/unit tests and Chromium/Firefox/WebKit E2E regression tests |

---

## 7. System Architecture

```mermaid
flowchart TB
    Browser["Browser SPA (React 19 + Recharts + Motion)"]
    Server["Node.js HTTP Server (server/index.mjs)"]
    API["REST API & Auth/RBAC (server/api.mjs)"]
    SSE["Realtime SSE Hub (server/realtime.mjs)"]
    DB[("SQLite Database\n(node:sqlite / data/learnspace.db)")]
    R2["Cloudflare R2 Bucket\n(MP4 Videos & WebVTT Subtitles)"]
    AI["AI Providers\n(Gemini / Groq / Ollama / Fallback)"]
    Mail["Email Service\n(Apps Script Webhook / SMTP / Resend / SES)"]

    Browser <-->|"HTTPS / JSON + CSRF + Cookies"| Server
    Browser <-->|"EventSource (SSE)"| SSE
    Browser -->|"Range Requests (206) & VTT"| R2
    Server --> API
    Server --> SSE
    API <--> DB
    API -->|"HTTPS Prompt + Context"| AI
    API -->|"Transactional Email"| Mail
```

---

## 8. Application Workflow

```mermaid
sequenceDiagram
    participant Admin
    participant Trainer
    participant Trainee
    participant API as Node API + SQLite

    Admin->>API: Create batch & invite/enroll Trainee
    Trainer->>API: Create course, video lessons & assessments
    Admin->>API: Assign published course to batch
    Trainee->>API: Sign in & watch lesson video (watch_credit synced)
    Trainee->>API: Mark lesson complete (409 until video watched)
    Trainee->>API: Submit assessment answers
    API-->>Trainee: Server grades score %, errors & elapsed time
    Trainer->>API: Review cohort analytics, submissions & send feedback
    Trainee->>API: Earn certificate & verify via /?certificate=code
```

---

## 9. Installation and Local Setup

### Prerequisites
- **Node.js `24.0.0` or higher** (uses built-in `node:sqlite`)
- **npm**

### Development Setup
```sh
npm ci
npm run setup
npm run dev
```

Open `http://127.0.0.1:4173/`:
- `/` — Public landing page, course catalog, and batch schedule
- `/login` — Workspace sign-in (and optional demo role selector when `DEMO_MODE=true`)
- `/register` — Trainee self-registration
- `/app` — Authenticated Admin, Trainer, or Trainee workspace

### Production Build & Local Preview
```sh
npm run build
node --env-file-if-exists=.env server/index.mjs --demo
```

On Windows, **`Start-Learnspace.cmd`** can also be used once Node.js 24+ is installed.

---

## 10. Environment Variable Documentation

Copy `.env.example` to `.env` for local configuration (`.env` is gitignored — never commit real keys, passwords, or secrets):

| Variable(s) | Description |
| :--- | :--- |
| `HOST`, `PORT` | Server bind host (`127.0.0.1` locally, `0.0.0.0` in Render) and port (`4173`) |
| `DATABASE_PATH` | Path to the SQLite database file (defaults to `./data/learnspace.db`) |
| `NODE_ENV`, `APP_ORIGIN`, `COOKIE_SECURE` | Production runtime flag, canonical origin URL, and HTTPS cookie enforcement |
| `DEMO_MODE` | Enables (`true`) or disables (`false`) `/login` quick-fill demo selectors when `--demo` seeded |
| `ADMIN_EMAIL`, `ADMIN_NAME`, `ADMIN_PASSWORD` | Used by `npm run bootstrap` to create a non-demo initial administrator |
| `R2_PUBLIC_URL` | Base URL of public Cloudflare R2 bucket hosting MP4 lessons and `.vtt` subtitles |
| `LOCAL_COURSE_ROOT`, `LOCAL_COURSE_OWNER`, `LOCAL_COURSE_BATCHES` | Optional local folder import settings for offline/local course media |
| `GEMINI_API_KEY`, `GEMINI_API_KEY_2`, `GEMINI_API_KEYS`, `GEMINI_MODEL` | Primary/fallback Gemini API configuration for tutoring and debriefs |
| `GROQ_API_KEY`, `GROQ_MODEL`, `OLLAMA_URL`, `OLLAMA_MODEL` | Optional Groq cloud or local Ollama AI provider settings |
| `EMAIL_PROVIDER`, `EMAIL_FROM`, `REQUIRE_VERIFIED_EMAIL` | Mail driver (`webhook`, `smtp`, `resend`, `ses`, or `outbox`) and login verification gate |
| `EMAIL_WEBHOOK_URL`, `EMAIL_WEBHOOK_SECRET` | Webhook endpoint URL and shared request header secret (`X-Mailer-Secret`) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` | Optional SMTP transport configuration |
| `RESEND_API_KEY`, `SES_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Optional Resend or AWS SES v2 credentials |
| `WHATSAPP_SUPPORT_NUMBER`, `STRUCTURED_LOGS`, `SENTRY_DSN`, `ERROR_WEBHOOK_URL` | Support link and optional observability/error telemetry configuration |

---

## 11. Testing Commands and Verified Results

| Command | Scope | Latest Verified Result |
| :--- | :--- | :--- |
| `npm test` | Backend API, RBAC, analytics, grading, media ranges, email transports, AI fallbacks, CSP (`node --test tests/*.test.mjs`) | **80 / 80 passed** (`0` failed, `0` skipped) |
| `npm run build` | Vite client bundle + Sites server adapter build | **PASS** |
| `npm run test:e2e` | Chromium Playwright end-to-end suite (`app.spec.mjs`, `responsive-nav.spec.mjs`, `final-qa-regression.spec.mjs`) | **18 / 18 passed** (`0` failed, `0` skipped) |
| Cross-Browser E2E | Same 18 Playwright specs executed across Chromium, Firefox (`1586`), and WebKit (`2405`) | **54 / 54 passed** (`18` × `3` browsers) |

Regression coverage includes `Range.getClientRects()` hero text-collision checks across 19 viewport sizes (`320×568` to `2560×1440` plus mobile landscape), touch `Tap to explore` behavior, sticky header anchor navigation, mobile drawer focus/scroll locking, invalid `?view=` recovery across all three role dashboards, and `Ask TAP` clearance.

---

## 12. Deployment Architecture

- **Blueprint (`render.yaml`):** Deploys a single Node.js web service (`npm ci && npm run build`, start command `node server/seed.mjs --demo && node server/index.mjs --demo`).
- **Media Delivery:** Course MP4 videos and WebVTT subtitle tracks are served directly from Cloudflare R2 (`R2_PUBLIC_URL`) with CORS and byte-range support so large video assets stay outside the Git repository and application container.
- **Email Delivery:** Configured via Render environment variables (`EMAIL_PROVIDER=webhook` / Google Apps Script relay in the demonstration environment).

---

## 13. Deployment and Data Persistence

- The project is currently deployed on **Render Free Tier** for functional demonstration and evaluation.
- **SQLite** (`node:sqlite`) is used for relational data storage (`data/learnspace.db`).
- **Cloudflare R2** hosts configured video and subtitle content externally from the web service.
- **Render Free Tier uses an ephemeral filesystem** with no persistent disk volume attached.
- **Newly created accounts, assessment results, messages, and progress may be lost on restart, spin-down, or redeploy** whenever Render replaces or recycles the service container.
- Demo data is initialized during startup (`node server/seed.mjs --demo`, which skips seeding if the `users` table already contains rows).
- Production persistence can be implemented using **Neon PostgreSQL**, **Supabase PostgreSQL**, or a **persistent disk**.
- **PostgreSQL migration requires backend query and schema changes** (replacing `node:sqlite` synchronous queries, SQLite-specific `PRAGMA` statements, and `schema.sql` dialect features with a PostgreSQL client and parameterized `$1` queries).
- **The current deployment is intended for demonstration purposes and must not contain real employee data.**

---

## 14. Current Limitations & Future Enhancements

### Current Limitations
- Render Free Tier cold starts (~50s wake-up after inactivity) and ephemeral disk resets on redeploy/container cycle.
- Live demonstration mode (`DEMO_MODE=true`) exposes role selector buttons on `/login` for evaluator convenience.
- Production email delivery via free webhook relays may occasionally route to spam depending on sender reputation without custom domain DNS verification.

### Future Enhancements
- Migrate database layer to managed PostgreSQL (Neon or Supabase) with automated migrations and backups.
- Upgrade transactional email to a verified custom domain with Resend or AWS SES (`REQUIRE_VERIFIED_EMAIL=true`).
- Disable `DEMO_MODE` (`DEMO_MODE=false`) and provision private administrator accounts via `npm run bootstrap` prior to real cohort onboarding.

---

## Additional Documentation & License

- [API Reference](docs/API.md)
- [Product Notes](PRODUCT.md)
- [Design Notes](DESIGN.md)
- [License](LICENSE) (local font licenses in `public/assets/fonts/LICENSE.txt`)
