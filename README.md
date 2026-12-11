# Learnspace — Full-stack Training Analytics Portal

A three-role learning platform built with React 19, a Node.js 24 HTTP API and SQLite. The approved warm ivory/orange/pastel design supports light, dark and System appearance. A new public landing page introduces the platform with original course artwork, a keyboard-accessible three-role preview, feature accordion, workflow, role explanations and FAQs. Admin and trainer have their own management dashboards. Authentication, permissions, progress, assessments, files and grading use the backend database.

## Computer science learning tracks

The demo launcher adds SQL & Databases, Data Structures & Algorithms, and Operating Systems to the December cohort on first run. Each track has three original Learnspace practice lessons and a five-question checkpoint (80% to pass). The nine optional lectures play inline through the official YouTube embedded player. Provider links are available if a network or provider blocks an embed. External viewing is not measured. Certificates are issued by Learnspace.

For a client database, run `node --env-file-if-exists=.env server/import-cs-tracks.mjs OWNER_ID [BATCH_ID]` once. Without a batch, assign the published courses later through the admin dashboard. Repeat imports preserve course edits, assignments and learner progress.

## Study studio and course discovery (1.4)

Browse published courses by category and request a seat in an upcoming batch. Administrators review requests and configure the WhatsApp support number in Learning records. The content-search assistant uses published catalog data, scoped progress and available lesson notes or caption excerpts. It runs locally without an external model key.

Study studio includes a visible-tab focus timer, UTC learning streaks, batch lesson rankings, a monthly agenda, course feedback, attendance-independent sign-in history and printable HTML certificates. Trainers can set assessment deadlines in Learning records. Certificates require all lessons and all published assessments. Existing lesson completions remain valid. New video completions require continuous playback coverage. Native playback pauses when the tab becomes hidden. Local MP4 durations are checked against the file. External video duration and tab visibility depend on browser reporting.

## Quick start on Windows

The delivery archive includes the compiled frontend. Install **Node.js 24 or newer**, extract the complete folder, and double-click **Start-Learnspace.cmd**. It creates a fictional demonstration database only if the default database is absent and starts the application. Open `http://127.0.0.1:4173/` for the public landing page. `/login` opens sign-in and `/app` opens the authenticated dashboard. Keep the terminal open while using it; Ctrl+C stops the server.

This compiled mode needs no npm installation: the server uses Node's built-in HTTP, crypto and SQLite modules. The provided command is for local demonstration. Use the fresh-database production setup below for client deployment.

| Role | Demo email | Demo password |
| --- | --- | --- |
| Admin | admin@learnspace.local | Learnspace@2026 |
| Trainer | trainer@learnspace.local | Learnspace@2026 |
| Trainee | trainee@learnspace.local | Learnspace@2026 |

Choose another role by signing out and signing in with its own account. The server verifies the stored role; the form does not grant a role. Additional seeded learners and a second trainer test batch isolation. Initial lessons, scores and submissions are fictional demonstration records; new actions persist in the same database.

## Development

```sh
npm ci
npm run setup
npm run dev
```

`setup` seeds demo records only into an empty database. Existing users/data are retained. `dev` serves the API and Vite frontend on the same port. Run `npm run build` and then `npm start` for the compiled frontend. For a seeded local compiled demo with account-fill controls, run `node server/index.mjs --demo`.

Copy `.env.example` to `.env` to set HOST, PORT or DATABASE_PATH. Defaults are loopback, port 4173 and `data/learnspace.db`. Stop the old process before using the same port. Do not open index.html directly: the authenticated application needs its HTTP API.

## Three workspaces

| Role | Dashboard and workflows | Data boundary |
| --- | --- | --- |
| Admin | Platform metrics, accounts/activation/password reset, batches and trainer assignment, enrollments, course assignment, courses, assessments, grading, CSV reports and activity log | Organisation-wide |
| Trainer | Cohort metrics and score chart, low-score attention list, batch/trainee progress, owned course and lesson editing, question-bank creation/publication, assignments, protected file review, grading/feedback, CSV export | Assigned batches and owned courses; cannot edit another owner's course |
| Trainee | Course feature and module path, video/content player, saved lesson notes, ordered completion, assessment attempts and explanations, file/text submission, trainer feedback and progress chart | Own records and published courses assigned through enrollment |

Create a course with modules/lessons, publish it and assign it to a batch. Enroll a trainee in that batch. Create a published assessment and practical assignment for the course. The trainee completes lessons and submits work; the trainer reviews it. Dashboard values, study sessions, practical lab states, unread badges, inbox threads, and read receipts synchronize in real time over authenticated Server-Sent Events (`/api/events`) with manual refresh also available.

Assessment percentages, errors and durations are calculated by the server from answers and the server start time. Each submitted attempt is a separate immutable result. Answer keys are not sent to trainees before submission. Assignments use raw marks out of their configured maximum and feedback is visible to the trainee. A graded submission cannot be overwritten by its trainee.

## Appearance and interaction

Use the sun/moon/monitor control in the public navigation, sign-in screen, or any dashboard. Choose Light, Dark, or System. System is the default and follows the device colour scheme. The selected preference is saved in this browser and synchronised with other tabs; it is not a per-account server setting. Appearance is applied before React starts to avoid a flash of the other theme.

Light mode uses warm ivory, burnt orange and pastel learning panels. Dark mode uses graphite-green surfaces and pale-orange actions with dark ink. Both modes retain distinct, readable status colours. The same course artwork and dashboard structures serve both themes. New components use semantic `--ls-*` tokens; compatibility aliases preserve existing dark component values and map their light variants to those roles.

The public hero has a selectable Learn / Practise / Grow graphic using the existing tactile course artwork. The selected step, role-preview indicator, preview content and saved weekly-goal progress provide bounded motion. Workspace changes use a short fade. Device reduced-motion preferences remove spatial movement. No animation runs on a timer or loops indefinitely.

## Personal learning tools

Trainees have **My desk**, with a planner, saved courses and a personal weekly lesson goal.

- Save or unsave a course from its catalog bookmark or lesson header. Saved courses remain private and only currently accessible courses are shown. Saved records survive restarts; removing course access hides the entry.
- Set a weekly target from 1 to 50 completed lessons. The default is 5. The target persists; the count is calculated from unique lesson completions in the current Monday–Sunday UTC week, so the count changes naturally at the next week boundary.
- See open practical assignments, unresolved learning plans, and live/upcoming sessions together. Submitted assignments and resolved plans leave the to-do list. Plans submitted for trainer review appear in Awaiting review. Assignments and plan due dates use the labelled UTC day; sessions display local time.
- Download a session as an `.ics` calendar file from **My batch / Sessions** or **Sessions & plans**. Downloads keep the existing batch permissions and UTC event times. The app does not create an external calendar account or send invitations.

Schema extension 003 adds personal preferences and course bookmarks without replacing existing records.

## Training coordination and follow-up

Open **Sessions & plans** as admin/trainer, or **My batch** as trainee.

- Schedule batch sessions with a local start date/time, duration, optional assigned course, description and meeting URL. Times are stored as UTC milliseconds and displayed in the viewer's local time zone. This stores a meeting link; it does not create a video conference.
- Record present, late, absent or excused attendance after a session starts. Staff see the active enrolled roster; trainees see only their own status/note. The rate counts present/late over present/late/absent; unmarked and excused records are excluded.
- Publish normal or important batch announcements. Read/unread state belongs to each viewer. Trainee notifications link to updates and the batch workspace.
- Assign an individual learning plan with instructions, due date and optional assessment target. The trainee starts the plan, records progress and submits it for review. Only authorised staff resolve it. A score target requires a published assessment and a qualifying attempt started after the plan was assigned; the stored resolution links to that attempt.
- Filter reports by batch, course, inclusive UTC date range and search text. Summary values and the CSV export use the same filters. Averages count each submitted attempt, including retakes.

Schema extension 002 is additive and loads automatically when the server starts. Existing accounts and learning records are retained; existing databases are not filled with fictional new-feature examples. Fresh demo databases include clearly labelled example sessions, attendance, a batch update and a learning plan.

## Persistence and access

- SQLite schema, relationships, constraints and schema version are in `server/schema.sql`.
- Passwords use salted scrypt; random session tokens are hashed in storage. Session cookies are HttpOnly/SameSite=Strict, with 24-hour expiry, logout revocation and Secure cookies in production.
- Authenticated writes require a CSRF token. Cross-origin writes are checked. Failed logins are rate limited.
- Role and batch/course permissions are enforced by the API, not just navigation visibility.
- Multi-record writes use transactions and bound SQL parameters. Audit events exclude passwords and tokens.
- Lesson notes are private per user/lesson. Files up to 10 MB are stored in SQLite and downloaded through an authorised endpoint. They are not publicly served paths.
- Deactivation revokes sessions. Enrollment/course removal revokes access while retaining learning history.

The main database is `data/learnspace.db`; WAL/SHM files may accompany it while running. Use a SQLite-consistent backup method, or stop the app before backing up the entire data directory. The delivery archive deliberately excludes the working database and sessions.

## Fresh client deployment

Use a persistent Node.js 24+ host with HTTPS and a new database path. Do not deploy the seeded database or its shared demonstration passwords. Set `ADMIN_EMAIL`, `ADMIN_NAME` and a unique `ADMIN_PASSWORD` of at least 12 characters in `.env`, then run `npm run bootstrap` once. Bootstrap refuses to replace an existing user database. Set `NODE_ENV=production`, `APP_ORIGIN` to the exact HTTPS origin, and `COOKIE_SECURE=true`; build and start behind the HTTPS reverse proxy. Demo quick-fill controls are disabled in production.

The retained `.openai`/Worker adapter is for the former static frontend preview only. It does not host this Node/SQLite backend. The full-stack runtime is `server/index.mjs` and needs durable disk. No public deployment was performed.

## Validation

Run `npm run build` followed by `npm test`.

Tests cover role and batch isolation, no premature answer-key exposure, server scoring/time and replay protection, ordered/idempotent completion, private saved notes, attachment access, grading, enrollment, account deactivation, session expiry/revocation, CSRF/origin validation, login limits, database reopening, scoped CSV, HTTP login/cookie/logout, static asset handling and a full newly-created course-to-grading workflow. A React server-render contract check exercises all three dashboards with real API payload shapes and the empty trainee state. This is not a browser visual test.

The compiled application has been verified in the browser, including mobile playback/seek and exact playback resume after switching lessons, plus admin-to-trainer and admin-to-trainee message delivery, unread indicators and recipient replies. The development HTML/bootstrap CSP has a dedicated HTTP regression check. The in-app browser still showed a blank development page in this session; use the verified compiled launcher for the review. This is bounded QA, not complete form, keyboard or accessibility UAT. See design-qa.md for evidence and remaining checks.

## Current delivery limits

This is a functional full-stack training portal. Seed videos use explicitly labelled sample footage; trainers can replace them with direct HTTP(S) MP4/WebM links. Self-registration, verification emails, expiring password-reset links, and staff/cohort invitations support SMTP, Resend, or AWS SES when configured (and outbox/direct invite links in local/demo mode), while dashboard/chat/lab updates stream over SSE (`/api/events`). Hosted media transcoding, payments, and external CRM integrations are not included. The client should complete visual/UAT checks, operational backup/monitoring and deployment configuration before launch. SQLite and local blob storage suit a small single-instance portal; larger deployments should plan database/storage scaling.

## Version 1.3.1 continuation

Playback now saves its last position when leaving a lesson, in addition to periodic, pause and visibility saves. The development HTML adapter authorizes the generated React bootstrap using its exact CSP hash, while production keeps its existing script policy. No working accounts, courses or learning history were replaced.

## Source map

- `src/PortalApp.jsx`, `routes.js`: public/login/app navigation, authentication and lazy role loading.
- `src/LandingPage.jsx`, `LearningJourney.jsx`, `landing.css`: interactive public landing page.
- `src/ThemeProvider.jsx`, `AppearanceControl.jsx`, `appearance.js`, `appearance.css`, `theme-aliases.css`, `public/theme-init.js`: persisted browser appearance and semantic themes.
- `src/LearningDesk.jsx`, `planner.js`, `interactive.css`: saved courses, weekly goal, task planner and motion.
- `src/TrainingWorkspace.jsx`, `ReportsExplorer.jsx`, `training.css`: sessions, attendance, plans, updates and filtered reports.
- `src/TraineePortal.jsx`, `LearningHome.jsx`, `WorkspaceHeader.jsx`: trainee experience.
- `src/StaffPortal.jsx`: separate admin/trainer views and management forms.
- `src/api.js`: cookie/CSRF-aware API requests and attachment reading.
- `src/refined.css`, `portal.css`: approved theme and new responsive role views.
- `server/index.mjs`: HTTP/static/development server.
- `server/api.mjs`, `service.mjs`: validated routes, permissions, scoped data and analytics.
- `server/training-api.mjs`, `training-data.mjs`: scoped training workflows and analytics.
- `server/learner-api.mjs`, `learner-data.mjs`, `calendar.mjs`: personal learning data and calendar exports.
- `server/db.mjs`, `schema.sql`, `security.mjs`: persistence and authentication.
- `server/seed.mjs`, `fixtures.mjs`: explicit demo seed / fresh administrator bootstrap.
- `docs/API.md`: endpoint and payload documentation.
- `tests/`: backend, HTTP, workflow, rendering-contract and retained adapter checks.

Course artwork is generated for this project. Local Inter and Space Grotesk font files retain their SIL Open Font License in `public/assets/fonts/LICENSE.txt`.

## Local Docker / DevOps course collection

The current machine is linked to **C:\Docker Course**. The import contains 147 MP4 lessons, 147 matching SRT subtitle files and 20 video-bearing modules:

| Course | Modules | Video lessons |
| --- | --- | --- |
| Docker Foundations | 5 | 44 |
| Docker Swarm & Registries | 5 | 23 |
| Kubernetes Essentials | 6 | 37 |
| Docker Security & Advanced Topics | 4 | 43 |

The courses are published, owned by the existing trainer and assigned to the December cohort. No learner completions or scores were invented. Original course media stays in its source folder (about 13.64 GiB); it is not copied into public assets, the database or the delivery ZIP. The server streams authorised files with byte ranges for seeking, serves subtitles as WebVTT and records each trainee’s playback position independently. Saving playback does not mark a lesson complete. Mark complete, notes, bookmarks, next/previous lesson and trainer-created assessments remain separate learning actions.

On this machine, the existing database already has the links. On a fresh seeded demonstration database the launcher links C:\Docker Course automatically if that folder exists. For another folder or database, run:

```powershell
node --env-file-if-exists=.env server/import-courses.mjs --root 'C:\Docker Course' --owner trainer --batches december
```

Use real user and batch IDs for a client database. The importer is idempotent for the same collection and can refresh file links after moving the root. Keep the folder available on the server machine. A browser on another computer receives the video over the app server; it does not read that computer’s C: drive. A hosted deployment needs its own accessible media storage; the local folder is not uploaded automatically.

## Messages and batch discussions

Open Messages in a staff sidebar or the trainee navigation (Profile → Messages on mobile). Start a private thread from New message or open a batch discussion. Messages persist in SQLite, support earlier-message pagination, unread counts, sent/read receipts for direct messages, per-conversation drafts during the current view, and Ctrl/Command+Enter to send. Text only; file attachments, push notifications and video calls are not included. Open threads update every three seconds while visible, without sockets or an online-status claim.

Admins can contact all active accounts; trainers can contact admins, other trainers and their currently assigned trainees. Trainees can contact admins, their assigned trainers and peers sharing a batch. Direct messages are readable only by the two participants, including when the requester is an admin. Batch discussions are visible to current members, the assigned trainer and admins. Permission changes are checked on every read/send. Messages are limited to 4000 characters and 30 sends per minute per sender. Client message references prevent duplicate sends after a retry. Two browser-check messages in the working demo database are explicitly labelled [Demo test].

## Verification for version 1.3

50 automated tests passed, including actual HTTP byte-range/HEAD/caption serving, playback privacy, natural/idempotent import, message scope/receipts/pagination/send limits and the existing full learning workflow. The production frontend builds successfully. Browser checks covered the first real Docker clip (play, seek, pause, save and resume), two-way demo chat with unread/read receipts, batch-discussion opening and mobile/desktop layouts. Other video codecs/content have not each been played through. Original client content and production deployment remain separate from this local demonstration.

## Practical lab and local DevOps course archive

Open **Practical lab** from a role dashboard. A trainer enables a batch.
A trainee follows a prototype job ticket and records four print-preparation
decisions. The timeline preserves choices and hints. A subsequent run uses
the next of three part variants. Staff can record feedback or approve a
fully correct, unassisted run. Approval covers this browser exercise.

Staff can enter station availability and usage. Administrators can attach
a training evidence reference for the assigned trainer. Utilisation is
calculated over logged available minutes. Missing usage has no percentage.
The experimental estimate uses prior completed runs. Its logistic regression
benchmark uses separate simulated learners for training and testing. Run
`node scripts/train-practice-model.mjs` to regenerate the model.

For the December demonstration database, import the Downloads archive with
Python 3 and Node 24 from the repository root, after running npm run setup:

```powershell
python scripts/extract-course-media.py "$env:USERPROFILE/Downloads/devops shi.zip" ../devops-library
node server/import-courses.mjs --root ../devops-library --owner trainer --batches december
```

This archive contains 144 video lessons and 144 subtitle files across 20
modules. The earlier 147-lesson inventory describes a separate collection.
Extracted media is external to the Git repository and must remain available
to the Node host. The four imported courses are accessible through Courses.
