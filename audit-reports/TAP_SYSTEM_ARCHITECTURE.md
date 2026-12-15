# TAP — System Architecture & Project Structure

## 1. Complete Project Directory Tree

Excludes `node_modules/`, `dist/`, `.git/`, `storage/`, `playwright-report/`, and `test-results/`.

```text
learnspace/
├── .env.example                    # Template for server, AI, R2, email & telemetry env vars
├── .github/workflows/verify.yml    # GitHub Actions CI: build, 79 node tests, 5 Playwright E2E
├── .openai/hosting.json            # Sites hosting metadata
├── index.html                      # SPA HTML shell, PWA manifest & pre-paint theme-init.js
├── package.json                    # Scripts (dev/build/start/setup/test/test:e2e/import:courses) & deps
├── playwright.config.mjs           # Playwright config (port 4179, isolated e2e-server.mjs)
├── render.yaml                     # Render Free Tier blueprint (Node 24, R2_PUBLIC_URL, Gemini keys)
├── vite.config.mjs                 # Vite 6 React build config (outDir: dist/client)
├── docs/                           # Architecture notes, API docs, debrief scenarios, local-course-catalog.json
├── public/                         # Static assets: favicon.ico, manifest.webmanifest, tap-push.js, theme-init.js
│   └── assets/                     # Self-hosted Cardo/Inter/Space Grotesk .woff2 fonts, PWA icons, course SVGs/WebPs
├── scripts/
│   ├── extract-course-media.py     # Safe zip extractor for local MP4/SRT course archives
│   ├── prepare-sites-build.mjs     # Packages dist/server & dist/.openai/hosting.json
│   ├── train-practice-model.mjs    # Trains logistic regression weights in server/practice-model.json
│   └── evaluate-*.mjs / rehearse-* # Offline evaluation helpers for debrief & practical scenarios
├── server/
│   ├── index.mjs                   # ENTRY POINT: HTTP server, Vite dev middleware, static/CSP, startup seeding/R2
│   ├── db.mjs                      # SQLite (node:sqlite) connection, WAL mode, schema & column migrations
│   ├── schema.sql                  # Core + extensions 002–009 SQLite schema (users, courses, attempts, Q&A, rate_limits)
│   ├── practical.sql               # Practical & spatial lab, video_coverage, certificates, push tables
│   ├── lab-schema.sql              # Lab equipment, daily usage, faculty training tables
│   ├── api.mjs                     # Main REST router, auth/session/CSRF/rate-limit middleware, core CRUD & grading
│   ├── security.mjs                # scrypt hashing, token/digest, validators, magic-byte avatar check, CSV sanitizer
│   ├── service.mjs                 # Role/scope authorization helpers & workspace() payload builder
│   ├── analytics.mjs               # progressDetail() per-learner & per-course metrics
│   ├── grading.mjs                 # Legacy/unused grading helper
│   ├── training-api.mjs / -data.mjs# Live sessions, attendance, announcements, learning plans
│   ├── learner-api.mjs / -data.mjs # Bookmarks & weekly lesson goals
│   ├── learning-tools.mjs          # Course search (/tools/ask), certificates (/tools/award), streaks, leaderboard
│   ├── study.mjs                   # Discovery endpoint, focus timer, seat requests, feedback, study_certificates
│   ├── media.mjs                   # Protected /api/media/:id HTTP Range streaming, SRT->VTT captions, watch_credit
│   ├── mp4-duration.mjs            # Pure-JS ISO BMFF/MP4 mvhd duration parser
│   ├── import-courses.mjs          # Local & R2 catalog importer + SRT-to-VTT converter
│   ├── r2-catalog.json             # 4 DevOps courses, 18 modules, 121 R2 MP4/VTT lessons
│   ├── cs-tracks.mjs / import-cs-tracks.mjs # 3 CS tracks (SQL, DSA, OS) with lecture_references
│   ├── course-art.mjs              # Maps course titles to SVG artwork
│   ├── lesson-tutor.mjs            # In-lesson AI Study Tutor (Gemini/Groq/Ollama + quiz + diagram + fallback)
│   ├── lesson-answer.mjs           # Ask TAP public & authenticated assistant (Gemini/Groq/Ollama + fallback)
│   ├── debrief.mjs                 # Practical spatial attempt AI debrief (Gemini + deterministic evidence)
│   ├── discussions.mjs             # Threaded lesson Q&A CRUD, moderation & SSE/push triggers
│   ├── messaging.mjs               # Direct & batch chat with cursor pagination, idempotency, pins & read receipts
│   ├── calendar.mjs                # RFC 5545 .ics calendar generator for training sessions
│   ├── mailer.mjs                  # Transactional email (SMTP TLS/STARTTLS, Resend, AWS SES SigV4, outbox)
│   ├── push.mjs                    # VAPID Web Push subscription & delivery
│   ├── realtime.mjs                # SSE hub (20s heartbeat, scoped emitters, session revocation)
│   ├── telemetry.mjs               # Request metrics, X-Request-Id, redacted JSON logs, Sentry/webhook hook
│   ├── practical.mjs / -scenarios.mjs # Practical lab API & 3D-print scenarios
│   ├── spatial.mjs                 # 9x9 voxel spatial lab API & retention checks
│   ├── lab-insights.mjs / practice-model.mjs / .json # Lab utilization & ML readiness score
│   └── seed.mjs / fixtures.mjs     # Demo database seeder (users, batches, 3 sample courses)
├── shared/
│   ├── quiz-results.mjs            # Shared first-to-latest attempt comparison & unresolved assessment math
│   └── spatial.mjs                 # Shared spatial evaluation & coach rules
├── src/
│   ├── main.jsx / App.jsx          # React 19 entry point
│   ├── PortalApp.jsx               # Auth router, session restore, SSE lifecycle, lazy portal loader
│   ├── routes.js                   # Pathname router (/login, /register, /forgot-password, /reset-password, /verify-email, /invite, /app)
│   ├── api.js / realtime.js        # Fetch wrapper (CSRF, 401 handler) & singleton EventSource client
│   ├── LandingPage.jsx / Discovery.jsx / PublicTools.jsx / TrainingPreview.jsx # Public site & Ask TAP
│   ├── WorkspaceHeader.jsx / AppearanceControl.jsx / ThemeProvider.jsx / appearance.js # Header & light/dark theme
│   ├── StaffPortal.jsx / BatchOverview.jsx / TrainingWorkspace.jsx / ReportsExplorer.jsx # Admin & Trainer UI
│   ├── TraineePortal.jsx / LearningHome.jsx / LearningDesk.jsx / StudyStudio.jsx # Trainee UI
│   ├── CourseVideo.jsx / LecturePlayer.jsx / useLessonWatch.js # Video player & anti-skip watch enforcement
│   ├── LessonTutor.jsx / ArchitectureDiagram.jsx / LessonDiscussion.jsx / Messages.jsx # AI, Q&A & chat UI
│   ├── AnalyticsChart.jsx / LearnerProgress.jsx / MonthlyProgress.jsx / FocusTimer.jsx # Charts & study tools
│   ├── ProfileSettings.jsx / WelcomeBadge.jsx / UserAvatar.jsx # Profile, avatar upload, 3D lanyard badge
│   ├── PracticalLab.jsx / SpatialLab.jsx / PrintStudio.jsx / TrainingTools.jsx # Labs & competency records
│   ├── certificate.js / evidence-report.js / planner.js / analytics.js / data.js # Client helpers
│   └── *.css                       # Theme tokens, landing, portal, academy, lab & print styles
├── tests/                          # 23 test files (79 node:test cases)
├── tests-e2e/                      # Playwright E2E server (isolated tmpdir DB) & 5 browser specs
└── worker/index.js                 # Cloudflare Worker SPA fallback entry
```

---

## 2. Entry Points & Startup Sequence

- **Server Entry (`server/index.mjs:69-91`):**
  1. `connectDatabase()` (`server/db.mjs:6-35`) opens SQLite, enables `foreign_keys=ON`, `busy_timeout=5000`, `WAL` mode, runs `schema.sql`, `practical.sql`, `lab-schema.sql`, and applies additive `ALTER TABLE` column migrations.
  2. Evaluates `demoMode` (`index.mjs:71`): requires `--dev` or `--demo`, `NODE_ENV !== 'production'`, and `audit_logs` having `demo.seeded`. If true, imports 3 CS tracks (`importTracks`).
  3. Links video courses (`index.mjs:73-82`): if `R2_PUBLIC_URL` + `LOCAL_COURSE_OWNER` are set and no `local-%` courses exist, imports `server/r2-catalog.json`; otherwise scans `LOCAL_COURSE_ROOT` if `media_assets` is empty.
  4. Attaches `createApi(db, ...)` and `createHttpServer(dispatch, { development })`, mounts Vite middleware in `--dev`, and binds `HOST:PORT` (`127.0.0.1:4173` default).
- **Client Entry (`index.html` → `src/main.jsx` → `src/PortalApp.jsx`):**
  1. `public/theme-init.js` sets `data-theme` synchronously before paint.
  2. `PortalApp.jsx:31-35` fetches `GET /api/auth/me` and `GET /api/public-config`, starts `EventSource('/api/events')` when authenticated, and routes to `LandingPage`, auth screens, `TraineePortal`, or `StaffPortal`.

---

## 3. Architecture & Data-Flow Diagrams (12 Mermaid Diagrams)

### 3.1 Overall System Architecture
```mermaid
flowchart LR
  Browser["React 19 SPA (Browser)"] -->|HTTPS / Fetch + CSRF| Node["Node.js HTTP Server (server/index.mjs)"]
  Browser -->|EventSource SSE| SSE["Realtime Hub (server/realtime.mjs)"]
  Browser -->|MP4 + VTT Range Requests| R2["Cloudflare R2 Public Bucket"]
  Node --> API["REST Router & Auth (server/api.mjs)"]
  API --> DB[("SQLite (node:sqlite WAL)")]
  API --> Media["Local Media Streamer (server/media.mjs)"]
  API --> AI["AI Cascade (lesson-tutor.mjs / debrief.mjs)"]
  API --> Mail["Mailer (SMTP / Resend / SES / Outbox)"]
  AI -->|Failover| Gemini["Google Gemini API"]
  AI -->|Fallback 1| Groq["Groq API"]
  AI -->|Fallback 2| Ollama["Local Ollama"]
```

### 3.2 Frontend–Backend Communication
```mermaid
sequenceDiagram
  participant UI as React Component
  participant APIJS as src/api.js
  participant Server as server/index.mjs + api.mjs
  participant SSE as server/realtime.mjs
  UI->>APIJS: api('/lessons/1/notes', {method:'PUT', body})
  APIJS->>Server: PUT /api/lessons/1/notes (Cookie + X-CSRF-Token)
  Server->>Server: Origin + Sec-Fetch-Site + CSRF + Role check
  Server-->>APIJS: 200 JSON {ok:true}
  Server->>SSE: emitToUsers / emitToBatch('workspace.updated')
  SSE-->>UI: EventSource event -> refetch /api/workspace
```

### 3.3 Authentication Lifecycle
```mermaid
flowchart TD
  Start["Guest visits /register or /login"] --> Reg["POST /api/auth/register (trainee, >=12 char pw)"]
  Reg --> Hash["scrypt hash + email_verified=0 + auth_tokens(verify_email)"]
  Hash --> Mail["mailer.mjs sends verification link"]
  Login["POST /api/auth/login"] --> Rate["Check SQLite rate_limits (10/15m)"]
  Rate --> VerifyPW["scrypt timingSafeEqual (dummyHash if missing)"]
  VerifyPW -->|REQUIRE_VERIFIED_EMAIL=true & unverified| Block["403 EMAIL_NOT_VERIFIED"]
  VerifyPW -->|Valid| Sess["Insert sessions + access_history, set HttpOnly SameSite=Strict cookie"]
  Sess --> Me["GET /api/auth/me returns {user, csrf}"]
  Me -->|POST /api/auth/logout or /reset-password| Revoke["Delete session, end access_history, hub.revokeSession()"]
```

### 3.4 Role-Based Authorization
```mermaid
flowchart TD
  Req["Incoming /api/* Request"] --> Auth{"Session valid & active=1?"}
  Auth -->|No| R401["401 Unauthorized"]
  Auth -->|Yes| Role{"service.mjs role() check"}
  Role -->|admin| AdminOK["Full org access (users, batches, invites, audit, all reports)"]
  Role -->|trainer| ScopeT["batchAccess (trainer_id=user.id) & courseAccess (owner_id=user.id)"]
  Role -->|trainee| ScopeL["Enrolled batches & published courses only; no admin/DM-to-admin"]
  ScopeT -->|Out of scope| R403["403 Forbidden"]
  ScopeL -->|Out of scope| R403
```

### 3.5 Course Enrollment
```mermaid
flowchart LR
  Admin["Admin"] -->|POST /api/batches/:id/enrollments| Enroll["enrollments(batch_id, user_id)"]
  Admin -->|POST /api/invitations (batchId)| Invite["invitations -> POST /accept -> enrollments"]
  Trainee["Trainee"] -->|POST /api/study/request| SeatReq["seat_requests(pending)"]
  SeatReq -->|Admin POST /api/study/decision approved| Enroll
  Trainer["Admin / Trainer"] -->|POST /api/batches/:id/courses| BatchCourse["batch_courses(batch_id, course_id)"]
  Enroll --> Access["Trainee sees published courses in enrolled batches"]
  BatchCourse --> Access
```

### 3.6 Video Streaming & Tracking
```mermaid
sequenceDiagram
  participant V as CourseVideo + useLessonWatch.js
  participant S as server/media.mjs + api.mjs
  participant R2 as R2 / Local Media
  V->>R2: GET video_url (Range: bytes=0-)
  R2-->>V: 206 Partial Content (MP4 + VTT)
  V->>V: Block forward seek (> frontier + 0.05) & pause on tab hide
  loop Every 5s / pause / ended
    V->>S: PUT /api/lessons/:id/watch {frontier, duration}
    S->>S: Cap delta <= min(40s, elapsed*2 + 0.5s), update watch_credit
    V->>S: PUT /api/lessons/:id/playback {positionSeconds, ranges}
    S->>S: Update lesson_playback & video_coverage
  end
  V->>S: POST /api/lessons/:id/complete
  S->>S: Verify sequential order + watch_credit frontier >= duration - 0.05
```

### 3.7 Assessment Evaluation
```mermaid
flowchart TD
  Start["Trainee POST /api/assessments/:id/start"] --> Check["Verify published + courseAccess + no active attempt"]
  Check --> InsertA["Insert attempts(started_at, submitted_at=NULL); return questions WITHOUT correct_index"]
  InsertA --> Submit["Trainee POST /api/attempts/:id/submit {answers}"]
  Submit --> Exp{"Expired (>2h) or wrong length?"}
  Exp -->|Yes| Err["409 / 400"]
  Exp -->|No| Grade["Server grades: correct, score=round(correct/total*10000)/100, errors=total-correct, seconds=now-started_at"]
  Grade --> Save["UPDATE attempts SET submitted_at, score, errors, seconds, answers_json"]
```

### 3.8 Analytics Generation
```mermaid
flowchart LR
  DB[("SQLite: attempts, completions, attendance, focus_sessions")] --> Svc["server/service.mjs workspace()"]
  DB --> Ana["server/analytics.mjs progressDetail()"]
  DB --> Shared["shared/quiz-results.mjs assessmentResults()"]
  Svc --> Batch["Batch average, attemptCount, daily UTC trend, trainee table"]
  Ana --> Learner["Per-course completion %, attempt history, assignment grades, attendance %"]
  Shared --> Compare["First-to-latest score delta & unresolved assessments (< pass_score)"]
  Batch --> UI["BatchOverview.jsx / AnalyticsChart.jsx / CSV Export"]
  Learner --> UI2["LearnerProgress.jsx / LearningHome.jsx"]
```

### 3.9 AI Assistant Workflow
```mermaid
flowchart TD
  Req["POST /api/lessons/:id/(explain|quiz|diagram) or /api/assistant/*"] --> Ctx["Load lesson notes + media_assets.subtitle_path (if local)"]
  Ctx --> G{"GEMINI_API_KEY* set?"}
  G -->|Yes| GCall["Try Gemini primary model -> fallback models -> next key"]
  GCall -->|Success| Out["Return AI response + citations"]
  GCall -->|Fail / 429| Gr{"GROQ_API_KEY set?"}
  G -->|No| Gr
  Gr -->|Yes| GrCall["Call Groq llama-3.1-8b-instant"]
  GrCall -->|Success| Out
  GrCall -->|Fail| Ol{"OLLAMA_URL set?"}
  Gr -->|No| Ol
  Ol -->|Yes| OlCall["Call Ollama /api/chat"]
  OlCall -->|Success| Out
  OlCall -->|Fail| FB["Deterministic rule-based / keyword fallback"]
  Ol -->|No| FB
```

### 3.10 Messaging Workflow
```mermaid
sequenceDiagram
  participant A as Sender (Messages.jsx)
  participant API as server/messaging.mjs
  participant DB as SQLite (conversations, messages)
  participant Hub as server/realtime.mjs
  participant B as Recipient (Messages.jsx)
  A->>API: POST /api/messaging/conversations/:id/messages {body, clientId}
  API->>DB: Verify membership + rate limit 30/m, INSERT OR IGNORE idempotent
  API->>Hub: emitToUsers(members, 'messaging.updated')
  Hub-->>B: SSE messaging.updated
  B->>API: GET /api/messaging/conversations/:id/messages?after=lastId
  B->>API: PUT /api/messaging/conversations/:id/read {lastMessageId}
  API->>Hub: emitToUsers(members, 'messaging.read')
```

### 3.11 Deployment Architecture
```mermaid
flowchart TB
  Git["GitHub (akashbha/TAP main)"] -->|Auto-deploy Blueprint| Render["Render Free Web Service (Node 24)"]
  Render -->|buildCommand| Build["npm ci && npm run build (dist/client)"]
  Render -->|startCommand| Boot["seed.mjs --demo && index.mjs --demo"]
  Boot --> EphemDB[("Ephemeral Container SQLite ./data/learnspace.db")]
  Boot -->|R2_PUBLIC_URL| LinkR2["importR2Catalog() links 121 lessons"]
  User["Browser (HTTPS)"] --> Render
  User -->|Video/VTT GET + Range| R2["Cloudflare R2 (pub-0ba984...r2.dev)"]
  Render -->|HTTPS REST| Gemini["Google Gemini API"]
```

### 3.12 Database Entity Relationships
*(Full ER diagram with all core, training, media, messaging, auth, Q&A, rate-limit, and lab entities is provided in `TAP_DATABASE_AUDIT.md`.)*
```mermaid
erDiagram
  users ||--o{ sessions : has
  users ||--o{ enrollments : joins
  batches ||--o{ enrollments : contains
  batches ||--o{ batch_courses : assigns
  courses ||--o{ batch_courses : assigned_to
  courses ||--o{ modules : contains
  modules ||--o{ lessons : contains
  lessons ||--o| media_assets : local_media
  users ||--o{ completions : completes
  courses ||--o{ assessments : has
  assessments ||--o{ questions : has
  assessments ||--o{ attempts : recorded_in
  users ||--o{ attempts : submits
```
