# TAP — Training Analytics Portal

**An end-to-end employee training, video learning, and cohort performance analytics platform for IT organizations.**

[![React](https://img.shields.io/badge/React-19-20232a?style=flat&logo=react&logoColor=61dafb)](https://react.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-24%2B-339933?style=flat&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![SQLite](https://img.shields.io/badge/SQLite-node%3Asqlite-003b57?style=flat&logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![Vite](https://img.shields.io/badge/Vite-6-646cff?style=flat&logo=vite&logoColor=white)](https://vite.dev/)
[![Cloudflare R2](https://img.shields.io/badge/Cloudflare-R2-f38020?style=flat&logo=cloudflare&logoColor=white)](https://developers.cloudflare.com/r2/)
[![Render](https://img.shields.io/badge/Render-Hosted-46e3b7?style=flat&logo=render&logoColor=000000)](https://render.com/)

[Live Demo](https://tap-training-portal.onrender.com/) · [Demo Login](https://tap-training-portal.onrender.com/login) · [GitHub Repository](https://github.com/akashbha/TAP) · [Installation Guide](#13-installation-and-local-setup)

---

## Table of Contents

- [Project Overview](#2-project-overview)
- [Live Demo and Demo Login Credentials](#3-live-demo-and-demo-login-credentials)
- [Problem Statement](#4-problem-statement)
- [Key Features](#5-key-features)
- [User Roles and Responsibilities](#6-user-roles-and-responsibilities)
- [How the System Works](#7-how-the-system-works)
- [Training Analytics](#8-training-analytics)
- [Technology Stack](#9-technology-stack)
- [System Architecture](#10-system-architecture)
- [Database Design](#11-database-design)
- [Project Structure](#12-project-structure)
- [Installation and Local Setup](#13-installation-and-local-setup)
- [Environment Configuration](#14-environment-configuration)
- [Deployment and Data Persistence](#15-deployment-and-data-persistence)
- [Future Enhancements](#16-future-enhancements)
- [Author](#17-author)
- [License and Documentation](#18-license-and-documentation)

---

## 2. Project Overview

**TAP (Training Analytics Portal)** is a full-stack web platform built to centralize structured employee training, technical video courses, server-graded assessments, and measurable learning analytics. It brings administrators, trainers, and trainees into a unified workspace where course delivery, practical exercises, and assessment outcomes are tracked in real time.

In many IT organizations, training materials live across disconnected video folders, spreadsheets, and chat threads—making it difficult to verify whether employees actually completed lessons, reduced errors over repeated attempts, or improved completion times. TAP solves this by coupling structured video courses and practical labs with server-side assessment grading that records **scores**, **error counts**, and **elapsed completion time** for every attempt.

Trainers use TAP to monitor individual learners and cohort trends, review practical submissions, mark attendance, and share targeted feedback. Administrators oversee users, batches, course assignments, and organization-wide progress exports. Meanwhile, trainees benefit from an AI-assisted study tutor, a public/workspace assistant (**Ask TAP**), focus timers, learning streaks, and verifiable completion certificates—giving organizations clear visibility into skill gaps and training effectiveness.

---

## 3. Live Demo and Demo Login Credentials

- **Live Application:** [https://tap-training-portal.onrender.com/](https://tap-training-portal.onrender.com/)
- **Direct Login:** [https://tap-training-portal.onrender.com/login](https://tap-training-portal.onrender.com/login)

| Role | Email | Password | Access Overview |
| :--- | :--- | :--- | :--- |
| **Administrator** | `admin@learnspace.local` | `Learnspace@2026` | Full platform governance: user/staff management, email invitations, batch creation, course & trainer assignment, cohort health, activity logs, and CSV exports |
| **Trainer** | `trainer@learnspace.local` | `Learnspace@2026` | Course/module/lesson authoring, assessment & assignment creation, submission grading, attendance, learning plans, practical lab reviews, and batch analytics |
| **Trainee** | `trainee@learnspace.local` | `Learnspace@2026` | Enrolled courses, R2 video lessons with subtitles, assessments, practical labs, personal analytics, AI Study Tutor, focus timer, streaks, messaging, and certificates |

**How to use the demo:**
- No registration is required for the seeded demo accounts above.
- On `/login`, expand **"Using the seeded demonstration database?"** and select **Admin**, **Trainer**, or **Trainee** to auto-fill credentials, then click **Sign in**.
- You can sign out at any time and switch roles to inspect each workspace.
- The demo environment is pre-populated with fictional training records. Because it is hosted on the **Render Free Tier**, the first request after inactivity may take up to 30–50 seconds while the instance wakes up.

> **Notice:** This public demonstration instance is intended solely for evaluation and must not be used to store real employee data or confidential organizational information.

---

## 4. Problem Statement

**Business Problem:**

Organizations running technical onboarding and upskilling cohorts need a reliable way to track whether trainees are genuinely progressing through assigned material and improving on evaluations—without relying on manual spreadsheets or unverified self-reporting.

**Proposed Solution:**

Develop a web-based training analytics system that stores trainee session results—including **scores**, **errors**, and **time taken**—and provides visual progress analytics for both individual trainees and training batches, backed by role-based access control and structured course delivery.

---

## 5. Key Features

### A. Training and Course Management
- Course catalogue with category filtering and batch discovery
- Structured modules and lessons with trainer authoring
- Video-based courses (Cloudflare R2 DevOps tracks and foundational CS tracks)
- Batch management, trainee enrollments, and seat request approvals
- Live training session scheduling with `.ics` calendar export and attendance tracking

### B. Assessment and Performance Analytics
- Server-side assessment grading (prevents client-side score tampering)
- Automatic calculation of percentage scores, error counts, and elapsed seconds
- Multiple assessment attempts with first-vs-latest improvement tracking
- Interactive individual and batch progress charts (`Score`, `Errors`, `Time` in UTC)
- Weighted course completion percentages and scoped CSV report exports

### C. Intelligent Learning Assistance
- **Ask TAP** floating assistant for public course/batch discovery and scoped learner queries
- **In-Lesson AI Study Tutor** with quick modes (*Explain simply*, *Real-life example*, *Step-by-step*, *Practice quiz*, and *Visual diagram*)
- **Lab Readiness Predictor** (logistic-regression readiness forecast from practical lab runs) and practical spatial debriefs
- Multi-provider AI failover chain: **Gemini → Groq → Ollama → deterministic rule-based fallback**

### D. Video Learning Experience
- Cloudflare R2 HTTP byte-range (`206`) video streaming with WebVTT English subtitles
- Automatic pause when switching browser tabs (`visibilitychange`)
- Persistent playback position saving and automatic resume across sessions
- Watch-progress frontier enforcement preventing forward-skipping into unwatched sections and blocking premature lesson completion
- Pre-logout playback & watch-credit synchronization with bounded timeout protection

### E. Communication and Collaboration
- Direct trainer–trainee and supported administrator messaging
- Shared batch group chat with read receipts and staff message pinning
- Threaded per-lesson Q&A discussions with real-time Server-Sent Events (SSE) updates
- Trainer feedback, learning plans, batch announcements, and notification popovers

### F. Learning Productivity and Engagement
- Built-in Focus Timer (`15m` / `20m` / `25m`) with tab-hide auto-pause
- Unified UTC daily learning streaks across lessons, assessments, and practical runs
- Course completion and practical mastery leaderboards
- Personal lesson notes, course bookmarks, and weekly lesson goals
- Practical assignments with file uploads (up to 10 MB) and trainer grading
- Completion certificates with public credential verification (`/api/verify/:code`)

### G. Authentication and Security
- Strict role-based access control (`admin`, `trainer`, `trainee`) and cohort/course resource scoping
- Scrypt password hashing (`N=16384, r=8, p=1`, 16-byte random salt, timing-safe comparison)
- `HttpOnly`, `SameSite=Strict` session cookies with `X-CSRF-Token` and `Origin` validation
- Email verification, password reset links, and staff/cohort email invitations
- Login/logout activity history and persistent SQLite API rate limiting

### H. User Experience
- Responsive layouts across desktop, tablet, and mobile viewports (with mobile drawer and bottom dock)
- Light and dark appearance themes with pre-paint initialization
- Interactive landing page with scroll-linked journey panels, accessible keyboard navigation, and `prefers-reduced-motion` support

---

## 6. User Roles and Responsibilities

### Administrator
- Creates and manages user accounts (trainers, trainees, admins) and sends email invitations.
- Creates training batches, assigns trainers and courses, approves seat requests, and manages enrollments.
- Monitors platform-wide cohort health, analytics charts, activity logs, email delivery logs, and exports scoped CSV reports.

### Trainer
- Authors and publishes courses, modules, lessons, assessments, and practical assignments.
- Monitors assigned batches and individual trainee progress, marks session attendance, and assigns learning plans.
- Reviews and grades practical submissions, moderates lesson Q&A, issues course/practical awards, and communicates with learners.

### Trainee
- Browses assigned courses, watches video lessons with anti-skip enforcement, saves notes, and bookmarks courses.
- Completes server-graded assessments, submits practical assignments, and uses the AI Study Tutor and Ask TAP.
- Tracks personal progress charts, UTC streaks, focus sessions, calendar events, and downloads verifiable completion certificates.

### Role-Based Feature Comparison

| Capability | Administrator | Trainer | Trainee |
| :--- | :---: | :---: | :---: |
| User accounts, invitations & role activation | ✓ | — | — |
| Create batches & manage enrollments | ✓ | — | — |
| Create & publish courses, assessments & assignments | ✓ | ✓ (owned) | — |
| Grade submissions & mark attendance | ✓ | ✓ (assigned) | — |
| View batch analytics & export CSV reports | ✓ (all) | ✓ (assigned) | — |
| View personal progress & export own attempts | — | — | ✓ |
| Watch video lessons, attempt quizzes & earn certificates | — | — | ✓ |
| Direct/batch messaging & lesson Q&A | ✓ | ✓ | ✓ |

---

## 7. How the System Works

1. **Batch Creation:** An Administrator creates a training batch and assigns a Trainer.
2. **Course Authoring:** Trainers create and publish courses containing modules, video lessons, assessments, and assignments.
3. **Course Assignment:** Courses are mapped to the active batch.
4. **Trainee Enrollment:** Trainees are enrolled directly or via email invitation links.
5. **Lesson Completion:** Trainees watch video lessons (enforcing watch-credit coverage and tab-pause rules) and mark lessons complete.
6. **Assessment Attempt:** Trainees start and submit assessments inside the portal.
7. **Server Recording:** The backend grades answers server-side and stores **score**, **error count**, and **elapsed seconds** in SQLite.
8. **Analytics Visualization:** Dashboards aggregate individual and cohort metrics into interactive UTC daily charts and CSV reports.
9. **Trainer Feedback:** Trainers review low-scoring or overdue learners, grade assignments, and assign targeted learning plans.
10. **Certification:** Once all lessons, required videos, and published assessments are completed, a verifiable completion certificate is issued.

```mermaid
flowchart LR
  A["1. Admin Creates Batch"] --> B["2. Trainer Publishes Courses"]
  B --> C["3. Courses Assigned to Batch"]
  C --> D["4. Trainees Enrolled"]
  D --> E["5. Video Lessons Watched"]
  E --> F["6. Assessments Submitted"]
  F --> G["7. Server Records Score, Errors & Time"]
  G --> H["8. Progress Charts & CSV Reports"]
  H --> I["9. Trainer Feedback & Learning Plans"]
  I --> J["10. Verifiable Certificate Issued"]
```

---

## 8. Training Analytics

Training analytics are central to TAP. Every assessment submission is graded on the server and persisted with raw counts (`correct`, `total`, `errors`, `score`, `seconds`, `submitted_at`), powering:

- **Individual Performance Analytics:** Per-trainee completion percentages, attempt history, first-vs-latest comparisons, attendance rate, and UTC daily score/error/time charts.
- **Batch Performance Analytics:** Cohort average scores, follow-up alerts for learners below assessment pass marks, awaiting-review counts, and filterable CSV exports.
- **Attempt Improvement Tracking:** Compares a learner's earliest submitted attempt against their latest attempt on the same assessment.

### Illustrative Example: Attempt Improvement Tracking

| Metric | First Attempt | Second Attempt | Net Change |
| :--- | :---: | :---: | :--- |
| **Score** | 60% | 80% | **+20 percentage points** |
| **Errors** | 4 | 2 | **2 fewer errors** |
| **Time Taken** | 150 seconds | 110 seconds | **40 seconds saved** |

*(Illustrative example showing how TAP highlights measurable learner improvement across retakes.)*

---

## 9. Technology Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | React, JavaScript, Vite, CSS | Single-page application, routing, dashboards, and responsive styling |
| **UI & Charts** | Recharts, Lucide React, Motion | Interactive progress charts, icons, and reduced-motion-aware animations |
| **Backend** | Node.js, Node.js HTTP Server, REST APIs | API routing, RBAC, server-side grading, streaming, and security enforcement |
| **Database** | SQLite (`node:sqlite`) | Relational persistence with WAL mode, foreign keys, and transactions |
| **Real-Time** | Server-Sent Events (SSE) | Live lesson Q&A updates, messaging, and workspace synchronization |
| **Video Storage** | Cloudflare R2 | Public CDN hosting for DevOps course MP4 videos and WebVTT subtitles |
| **AI Services** | Gemini, Groq, Ollama | Multi-provider LLM failover for Ask TAP, Study Tutor, and practical debriefs |
| **Email Service** | Google Apps Script Webhook (plus SMTP / Resend / SES) | Verification, password reset, and cohort invitation emails |
| **Hosting & VCS** | Render, Git, GitHub | Full-stack web service hosting and source control |

---

## 10. System Architecture

```mermaid
flowchart TB
  subgraph Users["Users"]
    Admin["Administrator"]
    Trainer["Trainer"]
    Trainee["Trainee"]
  end

  subgraph Frontend["React + Vite Frontend"]
    SPA["SPA Router, Dashboards, Video Player & Charts"]
  end

  subgraph Backend["Node.js HTTP Server"]
    Auth["Auth, Sessions & RBAC"]
    REST["REST API Dispatcher"]
    CourseMgr["Course, Batch & Training Manager"]
    Analytics["Assessment Grader & Analytics Engine"]
    SSE["SSE Realtime Hub"]
  end

  subgraph DataAndExternal["Storage & External Services"]
    SQLite[("SQLite Database")]
    R2["Cloudflare R2 (Video & VTT)"]
    AI["AI Providers (Gemini / Groq / Ollama)"]
    Mail["Email Service (Apps Script / SMTP / Resend / SES)"]
  end

  Admin --> SPA
  Trainer --> SPA
  Trainee --> SPA

  SPA <-->|"HTTPS JSON + CSRF"| REST
  SPA <-->|"SSE /api/events"| SSE
  SPA -->|"HTTP 206 Range + VTT"| R2

  REST --> Auth
  REST --> CourseMgr
  REST --> Analytics

  Auth --> SQLite
  CourseMgr --> SQLite
  Analytics --> SQLite
  REST --> AI
  REST --> Mail
```

The React frontend communicates exclusively with the Node.js REST API over same-origin HTTPS with `HttpOnly` session cookies and CSRF tokens, while subscribing to `/api/events` for live Q&A and messaging updates. Course videos and WebVTT subtitles stream directly from Cloudflare R2 using HTTP byte-range requests, while playback positions, watch-credit frontiers, assessment attempts, and analytics metrics are persisted in SQLite.

---

## 11. Database Design

TAP uses a relational SQLite schema managed via `server/schema.sql`, `server/practical.sql`, and `server/lab-schema.sql`:

- **Core Identity & Access:** `users`, `sessions`, `auth_tokens`, `invitations`, `access_history`
- **Curriculum & Cohorts:** `courses`, `modules`, `lessons`, `batches`, `enrollments`, `batch_courses`
- **Learning & Assessments:** `completions`, `watch_credit`, `lesson_playback`, `assessments`, `questions`, `attempts`, `assignments`, `submissions`
- **Collaboration & Outcomes:** `messages`, `conversations`, `lesson_threads`, `course_feedback`, `certificates`, `study_certificates`, `spatial_awards`

<details>
<summary>View Simplified Entity-Relationship Diagram</summary>

```mermaid
erDiagram
  USERS ||--o{ SESSIONS : holds
  USERS ||--o{ ENROLLMENTS : joins
  BATCHES ||--o{ ENROLLMENTS : contains
  BATCHES ||--o{ BATCH_COURSES : assigns
  COURSES ||--o{ BATCH_COURSES : mapped_to
  COURSES ||--o{ MODULES : contains
  MODULES ||--o{ LESSONS : contains
  USERS ||--o{ COMPLETIONS : records
  LESSONS ||--o{ COMPLETIONS : tracks
  COURSES ||--o{ ASSESSMENTS : defines
  USERS ||--o{ ATTEMPTS : submits
  ASSESSMENTS ||--o{ ATTEMPTS : grades
  USERS ||--o{ MESSAGES : sends
  USERS ||--o{ COURSE_FEEDBACK : writes
  COURSES ||--o{ COURSE_FEEDBACK : receives
  USERS ||--o{ CERTIFICATES : earns
  COURSES ||--o{ CERTIFICATES : certifies
```

</details>

---

## 12. Project Structure

```text
TAP/
├── docs/                  # API and architecture reference notes
├── public/                # Static icons, PWA manifest, theme-init script, course artwork
├── scripts/               # Build packaging and model-training scripts
├── server/                # Node.js HTTP server, API routes, SQLite schemas, seeding, AI & mailer
├── shared/                # Shared assessment scoring and practical rubric logic
├── src/                   # React frontend components, portals, video player, charts & styles
├── index.html             # Application HTML entry point
├── package.json           # Scripts and project dependencies
├── render.yaml            # Render deployment blueprint
└── vite.config.mjs        # Vite bundler configuration
```

---

## 13. Installation and Local Setup

### Prerequisites
- **Node.js 24+**
- **npm**
- **Git**

### Local Development Setup

```bash
git clone https://github.com/akashbha/TAP.git
cd TAP
npm ci
npm run setup
npm run dev
```

Once running, open **[http://127.0.0.1:4173/](http://127.0.0.1:4173/)**.

### Production Build & Start

```bash
npm run build
npm start
```

---

## 14. Environment Configuration

Copy `.env.example` to `.env` for local configuration and adjust values as needed. Never commit `.env` or secret values to source control.

<details>
<summary>View Environment Variable Reference</summary>

| Group | Variables | Purpose |
| :--- | :--- | :--- |
| **Application** | `HOST`, `PORT`, `APP_ORIGIN`, `NODE_ENV`, `WHATSAPP_SUPPORT_NUMBER` | Bind host/port, origin validation, environment mode, and optional support link |
| **Database** | `DATABASE_PATH` | SQLite database file path (defaults to `./data/learnspace.db`) |
| **Authentication** | `COOKIE_SECURE`, `REQUIRE_VERIFIED_EMAIL`, `ADMIN_EMAIL`, `ADMIN_NAME`, `ADMIN_PASSWORD` | Secure cookie flag, email verification enforcement, and initial admin bootstrap |
| **Demo Mode** | `DEMO_MODE` | Enables seeded demo accounts and login quick-fill (`false` recommended for private deployments) |
| **Media Storage** | `R2_PUBLIC_URL`, `LOCAL_COURSE_ROOT`, `LOCAL_COURSE_OWNER`, `LOCAL_COURSE_BATCHES` | Cloudflare R2 public base URL or server-side local media import settings |
| **AI Providers** | `GEMINI_API_KEY`, `GEMINI_API_KEY_2`, `GEMINI_MODEL`, `GROQ_API_KEY`, `GROQ_MODEL`, `OLLAMA_URL`, `OLLAMA_MODEL`, `ENABLE_GEMINI_IMAGE` | Optional LLM provider keys and fallback model settings |
| **Email** | `EMAIL_PROVIDER`, `EMAIL_FROM`, `EMAIL_WEBHOOK_URL`, `EMAIL_WEBHOOK_SECRET`, `SMTP_*`, `RESEND_API_KEY`, `SES_REGION`, `AWS_*` | Transactional email transport (`webhook`, `smtp`, `resend`, `ses`, or local outbox) |

</details>

---

## 15. Deployment and Data Persistence

| Component | Service | Role |
| :--- | :--- | :--- |
| **Frontend & Backend** | Render | Single Node.js web service serving the built React SPA and REST/SSE APIs |
| **Database** | SQLite | Embedded relational storage initialized during startup |
| **Video Storage** | Cloudflare R2 | Public object storage for course videos and `.vtt` subtitles |
| **Source Control** | GitHub | Source repository with automatic Render deployment on push |
| **Email Service** | Google Apps Script Webhook | Outbound verification, reset, and invitation emails |
| **AI Services** | Configured LLM Providers | Optional Gemini / Groq endpoints with rule-based fallback |

**Important Persistence Notice:**

The live deployment runs on the **Render Free Tier** for functional demonstration and evaluation. Because Render Free Tier instances use a **temporary (ephemeral) filesystem**, newly created accounts, messages, assessment attempts, and learning progress may reset to the initial seeded demo state whenever the instance spins down, restarts, or redeploys. Video assets remain unaffected on Cloudflare R2.

For permanent organizational use, production deployment requires:
- Migrating from ephemeral SQLite to a **managed PostgreSQL database** (such as Neon or Supabase, requiring backend query and schema updates) or attaching a **persistent disk** with automated backups.
- Setting `DEMO_MODE=false` with private administrative credentials and controlled user onboarding.

---

## 16. Future Enhancements

- **Persistent Cloud Database:** Migrate relational storage to managed PostgreSQL (Neon or Supabase) with versioned migrations.
- **Automated Backups and Recovery:** Scheduled database snapshots and documented point-in-time restoration procedures.
- **Advanced Skill-Gap Analytics:** Cross-cohort competency heatmaps and topic-level error clustering.
- **Personalized Learning Recommendations:** Adaptive next-lesson and remedial quiz suggestions based on attempt history.
- **Transcript-Grounded AI Assistance:** Fetch remote Cloudflare R2 `.vtt` captions directly for AI tutor context.
- **Organization-Level Reporting:** Multi-department executive rollups and scheduled summary exports.
- **Enterprise Authentication & SSO:** SAML / OIDC single sign-on integration for corporate identity providers.
- **Production Monitoring:** External uptime alerting, centralized error tracking, and HSTS enforcement.

---

## 17. Author

**Akash Bhagoji**

MCA — R V College of Engineering, Bengaluru

- **GitHub:** [https://github.com/akashbha](https://github.com/akashbha)
- **LinkedIn:** [https://www.linkedin.com/in/akash-bhagoji-3b18b6243/](https://www.linkedin.com/in/akash-bhagoji-3b18b6243/)
- **Portfolio:** [https://akash-bhagoji-portfolio.vercel.app/](https://akash-bhagoji-portfolio.vercel.app/)

---

## 18. License and Documentation

This project is licensed under the **MIT License** — see [LICENSE](./LICENSE) for details.

Additional repository documentation:
- [API Reference](./docs/API.md)
- [Product Specification](./PRODUCT.md)
- [Design System](./DESIGN.md)
