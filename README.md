# TAP — Training Analytics Portal

**Live Deployment:** https://tap-training-portal.onrender.com/

### Live Demo Accounts

Use the table below—or open `/login` and click **"Using the seeded demonstration database?"** to auto-fill any role in one click:

| Role | Email | Password | Scope |
| --- | --- | --- | --- |
| **Admin** | `admin@learnspace.local` | `Learnspace@2026` | Users, invitations, batches, course allotment, reports & audit logs |
| **Trainer** | `trainer@learnspace.local` *(or `arjun@learnspace.local`)* | `Learnspace@2026` | Courses, assessments, grading, sessions, attendance & cohort analytics |
| **Trainee** | `trainee@learnspace.local` *(or `riya@learnspace.local`)* | `Learnspace@2026` | Enrolled video courses, AI Study Tutor, quizzes, Q&A, desk & certificates |

> **Security Note:** These fictional demo accounts are enabled by `DEMO_MODE=true` alongside `--demo` seeding (`server/seed.mjs`). Before real production use, remove `DEMO_MODE=true`, delete demo data, and bootstrap a private admin account via `npm run bootstrap`.

TAP is a full-stack **IT Training Analytics Portal** built with **React 19**, **Node.js 24+**, **SQLite**, **Server-Sent Events (SSE)**, **Cloudflare R2**, and **Multi-Provider AI Tutoring**. It records trainee session results (**scores, errors, and time**), tracks progress per trainee and per batch, streams DevOps/IT video courses with WebVTT subtitles, and provides dedicated authenticated workspaces for **Admins**, **Trainers**, and **Trainees**.

---

## System Architecture

```mermaid
flowchart LR
    Client["Browser (React 19 SPA)"]

    subgraph Render["Render / Node.js 24 Server (server/index.mjs)"]
        Static["Static Frontend (dist/client)"]
        API["HTTP API & Auth (api.mjs)"]
        SSE["SSE Hub (/api/events)"]
        DB[("SQLite (data/learnspace.db)")]
        Tutor["AI Tutor & Ask TAP (lesson-tutor.mjs)"]
    end

    R2["Cloudflare R2 CDN (121 MP4 + 121 WebVTT)"]
    AI["AI Providers: Gemini Key 1 -> Key 2 -> Groq -> Ollama -> Fallback"]
    Mail["Email Delivery: SMTP / Resend / AWS SES / Outbox"]

    Client -->|"HTTPS Pages & API"| Static
    Client <-->|"REST + CSRF + Cookies"| API
    Client <-->|"Live SSE Stream"| SSE
    Client -->|"Direct 206 Range Video + VTT"| R2
    API --> DB
    API --> Tutor
    Tutor --> AI
    API --> Mail
```

---

## How the Platform Works (End-to-End Flow)

```mermaid
flowchart TD
    NewUser["New User (/register or /invite)"] --> Verify["Optional Email Verification (/verify-email)"]
    Verify --> Unassigned["Trainee Account (No batch/courses yet)"]
    Unassigned -->|"Option 1: Admin enrolls in Batches"| Batch["Batch (e.g. December Cohort)"]
    Unassigned -->|"Option 2: Trainee requests seat -> Admin approves"| Batch
    Unassigned -->|"Option 3: Admin sends Batch Invite link"| Batch

    Staff["Admin or Trainer"] -->|"Assigns Courses to Batch"| Batch
    Batch --> Learn["Trainee Studies Lessons (Video + WebVTT + Notes + Q&A)"]
    Learn --> AIHelp["AI Study Tutor: Explain Simply, Practice Quiz, SVG Diagram"]
    Learn --> Quiz["Takes Assessment (Server tracks Score %, Errors, Time)"]
    Quiz -->|"Live SSE Update"| Dash["Trainer & Admin Analytics Charts + CSV Export"]
    Quiz -->|"All lessons + assessments passed"| Cert["Certificates: Self-Download (Study Studio) or Signed (/?certificate=code)"]
```

---

## AI Study Tutor & Ask TAP Failover Flow

Both the in-lesson **AI Study Tutor** (`POST /api/lessons/:id/explain`, `/quiz`, `/diagram`) and **Ask TAP** (`/api/assistant/lesson`, `/api/assistant/public`) enrich prompts with the lesson's notes and parsed `.srt`/`.vtt` captions, then route through automatic failover:

```mermaid
flowchart LR
    Req["Trainee Prompt + Lesson Notes + Captions"] --> K1["Gemini Primary Key (GEMINI_API_KEY)"]
    K1 -->|"404 / 429 / 5xx"| M1["Gemini Fallback Models (gemini-3.5-flash-lite / 2.5-flash-lite)"]
    M1 -->|"Still failing"| K2["Gemini Backup Key (GEMINI_API_KEY_2)"]
    K2 -->|"Fails"| Groq["Groq API (GROQ_API_KEY)"]
    Groq -->|"Fails"| Ollama["Self-Hosted Ollama (OLLAMA_URL)"]
    Ollama -->|"Fails or Unconfigured"| Fallback["Deterministic Guided Lesson Fallback"]
```

---

## Key Features

### 1. Three Role-Based Workspaces
| Role | Capabilities | Access Boundary |
| --- | --- | --- |
| **Admin** | Platform KPIs, user accounts & deactivation, email invitations, batch creation, trainee enrollment, course assignment, assessment/assignment reports, CSV exports, audit logs | Organisation-wide |
| **Trainer** | Cohort analytics & score/error/time charts, low-score follow-up list, owned course/module/lesson editing, MCQ assessment builder, practical grading, live sessions/attendance, learning plans, verifiable certificate sign-off | Assigned batches and owned courses |
| **Trainee** | Course & module path, R2/local video player with watch-frontier tracking & subtitles, private notes, threaded Q&A, server-graded assessments, AI Study Tutor, focus timer, learning streaks, desk planner, downloadable certificates | Own records and enrolled published courses |

### 2. AI Study Assistance (Formatted Markdown + Interactive UI)
* **Explain Simply / Real-Life Example / Step-by-Step / Custom Question:** Renders clean bold headings, bullet lists, numbered steps, and inline code without raw markdown asterisks (`FormattedAnswer` in `src/LessonTutor.jsx` and `src/Discovery.jsx`), with lesson/caption citations.
* **Instant Practice Quiz (`POST /api/lessons/:id/quiz`):** Generates interactive multiple-choice questions on the lesson or any custom topic, with instant inline scoring and explanations.
* **Visual Architecture Diagram (`POST /api/lessons/:id/diagram`):** Generates layered system/workflow blueprints (e.g., *Architecture of Kubernetes*) rendered as crisp interactive SVG diagrams with node inspection and **SVG / PNG** download.

### 3. Real-Time Sync, Security & Media
* **Server-Sent Events (`/api/events`):** Real-time updates for workspace changes, threaded Q&A replies, direct/batch messages, unread badges, and practical labs.
* **Security:** Salted `scrypt` password hashing, `HttpOnly`/`SameSite=Strict` session cookies, CSRF header checks, origin verification, persistent SQLite rate limiting (`rate_limits`), strict Content Security Policy (self-hosted `Inter`, `Space Grotesk`, and `Cardo` fonts), and parameterized SQL queries.
* **Cloudflare R2 + Local Streaming:** Streams DevOps/Docker/Kubernetes courses (`121` `.mp4` videos + `121` `.vtt` subtitles, ~8.52 GiB) directly from Cloudflare R2 with `206` byte-range seeking and CORS-enabled captions, or from a local folder via `/api/media/:id`.
* **Light & Dark Theme:** 1-click iOS-style animated Sun-to-Moon toggle (`src/AppearanceControl.jsx`) with pre-paint initialization (`public/theme-init.js`) to prevent theme flash.

---

## Repository Structure

```text
.
├── .github/workflows/          # CI pipeline (build, Node tests, Playwright E2E)
├── docs/                       # API documentation
│   └── API.md
├── public/                     # Static assets, PWA manifest, icons, theme-init.js
│   └── assets/                 # Course SVGs, webp artwork, self-hosted fonts
├── scripts/                    # Build & hosting packaging scripts
├── server/                     # Node.js 24 HTTP server, API, SQLite, AI & media
│   ├── index.mjs               # Entry point (serves API, SSE, static client/dev Vite)
│   ├── api.mjs                 # REST routes, auth, CSRF, rate limiting
│   ├── db.mjs & schema.sql     # SQLite connection, WAL mode, additive migrations
│   ├── service.mjs             # Scoped workspace serialization & access guards
│   ├── lesson-tutor.mjs        # AI Study Tutor, Practice Quiz, SVG Diagram & failover
│   ├── lesson-answer.mjs       # Ask TAP assistant backend
│   ├── import-courses.mjs      # Local course & R2 catalog importer + SRT->VTT tool
│   ├── r2-catalog.json         # Manifest for 121 R2 Docker & Kubernetes lessons
│   ├── mailer.mjs              # SMTP / Resend / AWS SES / outbox transactional email
│   ├── realtime.mjs            # Authenticated SSE hub
│   └── telemetry.mjs           # Structured JSON logs, metrics & Sentry/webhook hook
├── shared/                     # Shared scoring & spatial helpers (client + server)
├── src/                        # React 19 UI components & CSS stylesheets
│   ├── LandingPage.jsx         # Public navbar, editorial hero & course discovery
│   ├── TrainingPreview.jsx     # Sample assessment preview card
│   ├── TraineePortal.jsx       # Trainee workspace, video lessons & assessments
│   ├── StaffPortal.jsx         # Admin & Trainer workspaces, batch & course modals
│   ├── BatchOverview.jsx       # Cohort analytics, follow-ups & trainee table
│   ├── LearnerProgress.jsx     # Individual score/error/time charts & streaks
│   ├── LessonTutor.jsx         # In-lesson AI tutor, quiz UI & FormattedAnswer
│   ├── ArchitectureDiagram.jsx # Interactive SVG diagram renderer + SVG/PNG export
│   ├── ProfileSettings.jsx     # Avatar upload, profile details & password change
│   └── AppearanceControl.jsx   # 1-click Light / Dark iOS-style toggle
├── tests/                      # 79 Node unit, integration, security, CSP & SSR tests
├── tests-e2e/                  # Playwright end-to-end browser specs
├── .env.example                # Environment variable template (never commit .env)
├── render.yaml                 # Render Blueprint deployment config
├── package.json
└── vite.config.mjs
```

---

## Quick Start (Local Development)

Requires **Node.js 24+**.

```sh
npm ci
npm run setup
npm run dev
```

Open `http://127.0.0.1:4173/`:
* `/` — Public homepage
* `/login` — Sign in
* `/register` — Trainee self-registration
* `/app` — Authenticated workspace

### Production Build & Local Demo

```sh
npm run build
node --env-file-if-exists=.env server/index.mjs --demo
```

On Windows, you can also double-click **`Start-Learnspace.cmd`** after installing Node.js 24+.

### Seeded Demo Accounts

All seeded demo credentials are listed in [Live Demo Accounts](#live-demo-accounts) above (`Learnspace@2026`). Additional sample trainees exist (`dev@learnspace.local`, `neha@learnspace.local`, `karan@learnspace.local`, `sara@learnspace.local`, `omar@learnspace.local`, `anaya@learnspace.local`).

> **Note:** Set `DEMO_MODE=true` to expose 1-click quick-fill buttons on `/login` even when `NODE_ENV=production` (only active when the database was seeded with `--demo`), or `DEMO_MODE=false` to hide them.

---

## Course Allotment & Certificates

* **Allotting courses to a new trainee:** Admin opens **Batches** → selects or creates a batch → clicks **Enroll trainee** (Admin only) and **Assign course** (Admin or Trainer). Trainees can also request a seat from **Upcoming batches** for Admin approval, or join automatically via an Admin **Batch Invite** link.
* **Self-service certificate:** Trainees go to **Tools ▾ → Study studio → Certificates and course feedback** and click **Download certificate** once all lessons and published assessments are completed.
* **Signed verifiable certificate:** Trainers/Admins open **Learning records** (or **Practical lab**) → **Course sign-off** → **Sign and issue certificate**, generating a public verification link (`/?certificate=<code>`).

---

## Cloudflare R2 & Render Deployment

1. **R2 Video Storage:** Upload course folders (`.mp4` + `.vtt`) to a Cloudflare R2 bucket with public access and CORS (`GET`, `HEAD`, `Range`).
2. **Convert SRTs & Generate Manifest (Optional for local folders):**
   ```sh
   node server/import-courses.mjs --root "C:\Docker Course" --owner trainer --batches december --base-url https://pub-xxxx.r2.dev --skip 19,20 --convert-vtt
   ```
3. **Render Blueprint (`render.yaml`):** Connect this repository on Render (**New → Blueprint**), set `GEMINI_API_KEY` / `GEMINI_API_KEY_2` (and `R2_PUBLIC_URL`, `APP_ORIGIN`), and deploy.

---

## Environment Configuration

Copy `.env.example` to `.env` (`.env` is gitignored — **never commit real keys or passwords**):

| Variable(s) | Purpose |
| --- | --- |
| `HOST`, `PORT`, `DATABASE_PATH` | Bind host (`127.0.0.1`), port (`4173`), SQLite path (`./data/learnspace.db`) |
| `NODE_ENV`, `DEMO_MODE`, `APP_ORIGIN`, `COOKIE_SECURE` | Production origin, demo quick-fill toggle, and secure session cookie flags |
| `R2_PUBLIC_URL`, `LOCAL_COURSE_ROOT`, `LOCAL_COURSE_OWNER`, `LOCAL_COURSE_BATCHES` | Remote R2 video/subtitle catalog base URL or local course directory |
| `GEMINI_API_KEY`, `GEMINI_API_KEY_2`, `GEMINI_API_KEYS`, `GEMINI_MODEL` | Primary & backup Gemini keys with automatic model failover |
| `GROQ_API_KEY`, `GROQ_MODEL`, `OLLAMA_URL`, `OLLAMA_MODEL` | Optional Groq / self-hosted Ollama AI providers |
| `EMAIL_PROVIDER`, `EMAIL_FROM`, `REQUIRE_VERIFIED_EMAIL` | Email delivery (`webhook`, `smtp`, `resend`, `ses`, or `outbox` when omitted) |
| `EMAIL_WEBHOOK_URL`, `EMAIL_WEBHOOK_SECRET` | HTTPS Google Apps Script / custom email relay URL & shared secret |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` | SMTP credentials (e.g., Gmail App Password for local/VPS use) |
| `RESEND_API_KEY`, `SES_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Resend or AWS SES v2 credentials |
| `STRUCTURED_LOGS`, `SENTRY_DSN`, `ERROR_WEBHOOK_URL` | Optional JSON logging and error reporting |

---

## Testing & Verification

```sh
npm run build      # Vite production build + Sites adapter prep
npm test           # 79 Node tests (API, DB, security, AI tutor, CSP, SSR)
npm run test:e2e   # Playwright end-to-end browser tests
```

---

## Additional Documentation

* [API Reference](docs/API.md)
* [Product Notes](PRODUCT.md)
* [Design Notes](DESIGN.md)
* [Design QA](design-qa.md)

---

## License

See [LICENSE](LICENSE) for details. Local font licenses are located in `public/assets/fonts/LICENSE.txt`.
