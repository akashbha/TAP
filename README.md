# TAP — Training Analytics Portal

**Live Deployment:** https://tap-training-portal.onrender.com/

A full-stack IT Training Analytics Portal built with **React 19**, **Node.js 24**, **SQLite**, **Server-Sent Events (SSE)**, and **AI Study Assistance**. It records trainee session results (**scores, errors, and time**), tracks progress per trainee and per batch, and gives admins, trainers, and trainees dedicated authenticated workspaces.

---

## Features

* **Three Role-Based Workspaces:**
  * **Admin:** Organisation-wide metrics, user accounts & deactivation, email invitations, batch management, trainee enrollments, course assignment, assessments, CSV reports, and audit logs.
  * **Trainer:** Cohort analytics & score charts, follow-up attention list, owned course/module/lesson editing, question-based assessments, practical submissions & grading, live sessions/attendance, learning plans, and verifiable certificate sign-off.
  * **Trainee:** Course & module path, video lessons with playback tracking & subtitles, private lesson notes, threaded Q&A discussions, assessments with instant server-side grading, study streak & focus timer, personal desk planner, and downloadable certificates.
* **AI Study Tutor & Ask TAP:**
  * In-lesson **Explain simply**, **Real-life example**, **Step-by-step breakdown**, **Practice quiz** (interactive MCQs), and **Visual architecture diagram** (SVG with SVG/PNG export).
  * Multi-provider failover: **Gemini** (`GEMINI_API_KEY`, `GEMINI_API_KEY_2`, or comma-separated `GEMINI_API_KEYS` with automatic model fallback), **Groq** (`GROQ_API_KEY`), self-hosted **Ollama** (`OLLAMA_URL`), and deterministic lesson-caption fallback.
* **Real-Time Updates (SSE):** Live sync across dashboards, Q&A discussions, inbox messages, unread counts, study studio, and practical labs over `/api/events`.
* **Authentication & Email Workflows:** Salted `scrypt` passwords, `HttpOnly`/`SameSite=Strict` cookies, CSRF & origin validation, persistent SQLite rate limiting, self-registration, email verification, password reset links, and staff/cohort invitations (`smtp`, `resend`, `ses`, or local `outbox` mode).
* **Media & Certificates:** Byte-range video streaming with SRT-to-WebVTT captions for local courses, plus both self-service downloadable certificates (**Study studio**) and trainer/admin-signed verifiable certificates (`/?certificate=<code>`).
* **Design & Accessibility:** Warm ivory Light mode and charcoal Dark mode (direct 1-click animated toggle), self-hosted fonts (`Inter`, `Space Grotesk`, `Cardo`), responsive desktop/mobile navigation, PWA manifest & icons, and `prefers-reduced-motion` support.

---

## Repository Structure

```text
.
├── .github/workflows/       # CI pipeline (build, Node tests, Playwright E2E)
├── docs/                    # API reference and engineering documentation
│   └── API.md
├── public/                  # Static assets, fonts, icons, manifest, theme-init.js
│   └── assets/              # Course SVGs, webp artwork, and self-hosted fonts
├── scripts/                 # Build packaging scripts
├── server/                  # Node.js HTTP API, SQLite DB, auth, AI, SSE, media
│   ├── index.mjs            # HTTP/static/dev server entry point
│   ├── api.mjs              # Route dispatch, auth, CSRF, rate limits
│   ├── db.mjs & schema.sql  # SQLite connection and schema
│   ├── lesson-tutor.mjs     # Study Tutor, quiz, diagram & multi-key AI failover
│   ├── lesson-answer.mjs    # Ask TAP assistant
│   ├── mailer.mjs           # SMTP / Resend / AWS SES / outbox email delivery
│   ├── realtime.mjs         # Authenticated SSE hub
│   └── telemetry.mjs        # Structured logs, metrics & error webhook/Sentry
├── shared/                  # Shared helpers used by both frontend and backend
├── src/                     # React 19 frontend components and theme stylesheets
│   ├── LandingPage.jsx      # Public homepage, navbar, and hero preview
│   ├── TraineePortal.jsx    # Trainee dashboard, courses, lessons & assessments
│   ├── StaffPortal.jsx      # Admin & Trainer dashboards and management modals
│   ├── LessonTutor.jsx      # In-lesson AI Study Tutor, quiz & diagram launcher
│   ├── ArchitectureDiagram.jsx
│   ├── ProfileSettings.jsx  # Avatar, profile details & password settings
│   └── AppearanceControl.jsx # Light / Dark iOS-style theme toggle
├── tests/                   # Node unit, integration, CSP & SSR contract tests
├── tests-e2e/               # Playwright end-to-end browser tests
├── .env.example             # Environment variable template (never commit .env)
├── package.json
└── vite.config.mjs
```

---

## Quick Start

### Development

Requires **Node.js 24+**.

```sh
npm ci
npm run setup
npm run dev
```

Open `http://127.0.0.1:4173/`.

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

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@learnspace.local` | `Learnspace@2026` |
| Trainer | `trainer@learnspace.local` | `Learnspace@2026` |
| Trainee | `trainee@learnspace.local` | `Learnspace@2026` |

> **Allotting courses:** Admin opens **Batches** → selects or creates a batch → clicks **Enroll trainee** (Admin only) and **Assign course** (Admin or Trainer).

---

## Certificates

1. **Self-Service Certificate (Trainee):** Go to **Tools ▾ → Study studio → Certificates and course feedback**, select the course, and click **Download certificate** once all lessons and published assessments are passed.
2. **Signed Verifiable Certificate (Trainer / Admin):** Open **Learning records** (or **Practical lab**) → **Course sign-off** → select learner & course → **Sign and issue certificate**. Issued certificates appear under **Issued certificates** with a public verification URL (`/?certificate=<code>`).

---

## Environment Configuration

Copy `.env.example` to `.env` (`.env` is gitignored — **never commit real API keys or passwords**):

| Variable(s) | Purpose |
| --- | --- |
| `HOST`, `PORT`, `DATABASE_PATH` | Server bind address, port (`4173`), and SQLite path (`./data/learnspace.db`) |
| `GEMINI_API_KEY`, `GEMINI_API_KEY_2`, `GEMINI_API_KEYS`, `GEMINI_MODEL` | Primary + backup Gemini keys with automatic failover (default model `gemini-2.5-flash`, auto-fallback to `gemini-3.5-flash-lite` / `gemini-2.5-flash-lite`) |
| `GROQ_API_KEY`, `GROQ_MODEL` | Optional Groq AI provider (`llama-3.1-8b-instant`) |
| `OLLAMA_URL`, `OLLAMA_MODEL` | Optional self-hosted Ollama provider (`llama3.2`) |
| `EMAIL_PROVIDER`, `EMAIL_FROM`, `REQUIRE_VERIFIED_EMAIL` | Transactional email (`smtp`, `resend`, `ses`, or `outbox` when omitted) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` | SMTP credentials (e.g., Gmail App Password) |
| `RESEND_API_KEY` | Resend API key |
| `SES_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | AWS SES v2 credentials |
| `STRUCTURED_LOGS`, `SENTRY_DSN`, `ERROR_WEBHOOK_URL` | Optional production logging & error tracking |
| `LOCAL_COURSE_ROOT`, `LOCAL_COURSE_OWNER`, `LOCAL_COURSE_BATCHES` | Optional local MP4 + SRT course directory linking |

---

## Testing & Verification

```sh
npm run build      # Vite production build + Sites adapter prep
npm test           # Node unit, API, security, CSP & SSR contract tests (77 tests)
npm run test:e2e   # Playwright end-to-end browser tests
```

---

## Production Deployment Checklist

1. Use a fresh SQLite database (do **not** deploy seeded demo accounts or passwords).
2. Set `NODE_ENV=production`, `APP_ORIGIN=https://your-domain.example`, `COOKIE_SECURE=true`, `ADMIN_EMAIL`, `ADMIN_NAME`, and a unique `ADMIN_PASSWORD` (12+ chars).
3. Run `npm run bootstrap` once to create the initial admin account.
4. Run `npm run build && npm start` behind an HTTPS reverse proxy with durable disk storage.

---

## Additional Documentation

* [API Reference](docs/API.md)
* [Product Notes](PRODUCT.md)
* [Design Notes](DESIGN.md)
* [Design QA](design-qa.md)

---

## License

See [LICENSE](LICENSE) for details. Local font licenses are located in `public/assets/fonts/LICENSE.txt`.
