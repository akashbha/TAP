# TAP — Complete Feature Status Matrix

**Status Legend:**
- **WORKING** — Implemented end-to-end (UI + API + DB) and verified by automated tests, E2E, or live inspection.
- **PARTIALLY WORKING** — Core path works, but specific sub-features, edge cases, or production configs are incomplete.
- **BROKEN** — Confirmed defect or runtime crash in current code.
- **NOT IMPLEMENTED** — Absent from the codebase.
- **NOT VERIFIED** — Code exists, but not directly executed/observed in live or isolated test runs during this audit.

---

## A. Public Website

| Feature | Role | Frontend (`src/`) | Backend (`server/`) | DB Tables | Endpoints | Status | Issues / Notes |
|---|---|---|---|---|---|---|---|
| Landing page & Hero | Guest / All | `LandingPage.jsx:57-74`, `TrainingPreview.jsx:1-30` | `index.mjs:56-64` | — | `GET /` | **WORKING** | Verified locally (E2E) and live (`200 OK`). Hero card shows illustrative 60%/90% preview. |
| Navigation & Active Tracking | Guest / All | `LandingPage.jsx:32-55` | — | — | `#platform`, `#workflow`, `#architecture`, `#batches` | **WORKING** | `IntersectionObserver` highlights active section; mobile drawer works. |
| Course catalog & categories | Guest / All | `Discovery.jsx:14-28` | `study.mjs:1-15` | `courses`, `modules`, `lessons` | `GET /api/discovery` | **WORKING** | Live Render returns 7 published courses. |
| Upcoming batches & seat request | Guest / Trainee | `Discovery.jsx:14-28` | `study.mjs:72-78` | `batches`, `seat_requests` | `GET /api/discovery`, `POST /api/study/request` | **WORKING** | Guest click saves batch in `sessionStorage` and routes to login/register. |
| Platform architecture diagram | Guest / All | `Discovery.jsx:25`, `ArchitectureDiagram.jsx:1-156` | — | — | — | **WORKING** | Interactive SVG nodes with SVG/PNG export. |
| How it works & Role previews | Guest / All | `LandingPage.jsx:62-66` | — | — | — | **WORKING** | Keyboard-accessible `role="tablist"` for Trainee/Trainer/Admin. |
| FAQ & Contact / Support | Guest / All | `LandingPage.jsx:70-74`, `Discovery.jsx:72` | `study.mjs:49-55` | `platform_settings` | `GET /api/discovery`, `POST /api/study/support` | **WORKING** | Admin can configure support WhatsApp number. |
| WhatsApp integration | Guest / All | `Discovery.jsx:72` | `study.mjs:14, 49-55` | `platform_settings` | `POST /api/study/support` | **WORKING** | Renders `wa.me` link when `WHATSAPP_SUPPORT_NUMBER` or DB setting is configured. |
| Ask TAP Chatbot (Public & Auth) | Guest / Auth | `Discovery.jsx:48-73` | `lesson-answer.mjs:1-146`, `api.mjs:265, 298` | `courses`, `batches`, `lessons`, `media_assets` | `POST /api/assistant/public`, `POST /api/assistant/lesson` | **WORKING** | Real AI (Gemini/Groq/Ollama) + deterministic keyword fallback. |
| Dark & Light mode | All | `AppearanceControl.jsx:1-47`, `ThemeProvider.jsx:1-13`, `public/theme-init.js` | — | — | — | **WORKING** | Verified by E2E; System option removed cleanly; `light`/`dark` persisted in `localStorage`. |
| Responsive design | All | `landing.css`, `training-landing.css`, `academy.css` | — | — | — | **PARTIALLY WORKING** | Works on 390px–1440px; `src/theme.css:2` sets `body { min-width: 360px }`, risking slight overflow on 320px viewports. |

---

## B. Authentication & Account Lifecycle

| Feature | Role | Frontend | Backend | DB Tables | Endpoints | Status | Issues / Notes |
|---|---|---|---|---|---|---|---|
| Trainee self-registration | Guest | `PortalApp.jsx:54-91` | `api.mjs:131-156` | `users`, `auth_tokens`, `sessions`, `rate_limits` | `POST /api/auth/register` | **WORKING** | Verified by unit tests + E2E. Enforces `role='trainee'`, >=12-char password. |
| Login & Demo Quick-Fill | All | `PortalApp.jsx:54-91` | `api.mjs:115-130`, `index.mjs:71` | `users`, `sessions`, `access_history`, `rate_limits` | `POST /api/auth/login`, `GET /api/public-config` | **PARTIALLY WORKING** | Login works; however `demoMode` is forced `false` when `NODE_ENV=production` (`index.mjs:71`), hiding demo quick-fill buttons on Render. |
| Logout | All | `WorkspaceHeader.jsx`, `StaffPortal.jsx` | `api.mjs:301` | `sessions`, `access_history` | `POST /api/auth/logout` | **WORKING** | Deletes session, closes `access_history`, revokes SSE, clears cookie. |
| Email verification | All | `PortalApp.jsx:87-114`, `TraineePortal.jsx:62` | `api.mjs:157-173, 269-293`, `mailer.mjs` | `users`, `auth_tokens`, `email_deliveries` | `POST /api/auth/verify-email`, `POST /api/auth/verification/resend` | **PARTIALLY WORKING** | Works locally/outbox and SMTP/Resend/SES in unit tests; on Render `emailProvider=outbox` (no real email sent). |
| Forgot password & Reset | All | `PortalApp.jsx:54-91, 116-138` | `api.mjs:174-221` | `users`, `auth_tokens`, `sessions`, `rate_limits` | `POST /api/auth/forgot-password`, `GET /api/auth/reset-password/validate`, `POST /api/auth/reset-password` | **PARTIALLY WORKING** | Token flow & session revocation verified; relies on `mailer.mjs` (outbox on Render). |
| Password validation | All | `PortalApp.jsx:54-91`, `ProfileSettings.jsx` | `security.mjs:20-23`, `api.mjs:136, 207, 348` | `users` | Register / Reset / Settings | **WORKING** | Minimum 12 chars enforced server-side (`scrypt` hashed). |
| Session persistence & expiry | All | `PortalApp.jsx:31-35`, `api.js:8` | `api.mjs:25, 266-268` | `sessions` | `GET /api/auth/me` | **WORKING** | 24h TTL (`lifetime=86400000`), HTTP-only `SameSite=Strict` cookie. On Render, lost on container restart. |
| Role-based redirects & protected pages | All | `PortalApp.jsx:37, 45`, `routes.js:1-10` | `service.mjs:47-82`, `api.mjs:294` | `users`, `sessions` | All `/api/*` | **WORKING** | Unauthenticated `/app` redirects to `/login`; `/api/*` enforces 401/403. |
| Account activation & deactivation | Admin | `StaffPortal.jsx:64` | `api.mjs:434-441` | `users`, `sessions`, `audit_logs` | `PATCH /api/users/:id` | **WORKING** | Prevents self-deactivation and last-admin deactivation. |
| Staff & cohort invitations | Admin / Guest | `StaffPortal.jsx:64`, `PortalApp.jsx:140-161` | `api.mjs:222-262, 375-433` | `invitations`, `users`, `enrollments`, `batches` | `GET/POST /api/invitations`, `POST /:id/resend`, `DELETE /:id`, `GET /preview`, `POST /accept` | **WORKING** | Verified by unit tests + E2E. |
| Login & logout history | All / Admin | `StudyStudio.jsx:20-35` | `api.mjs:126, 296, 301`, `study.mjs:44` | `access_history` | `GET /api/study` | **WORKING** | Records `started`, `last_seen`, `expires`, `ended`. |

---

## C. Admin Portal (`src/StaffPortal.jsx`)

| Feature | Role | Frontend | Backend | DB Tables | Endpoints | Status | Issues / Notes |
|---|---|---|---|---|---|---|---|
| Admin Dashboard (Overview) | Admin | `StaffPortal.jsx:63`, `BatchOverview.jsx:1-53` | `service.mjs:98-140` | `batches`, `users`, `attempts`, `enrollments`, `audit_logs` | `GET /api/workspace` | **WORKING** | Verified in `tests/workflow.test.mjs`. |
| User, Trainer & Trainee management | Admin | `StaffPortal.jsx:64` | `api.mjs:370-445` | `users`, `audit_logs` | `POST /api/users`, `PATCH /api/users/:id`, `POST /api/users/:id/password` | **WORKING** | Admin-created users default to `email_verified=1`. |
| Course management | Admin | `StaffPortal.jsx:66` | `api.mjs:467-481` | `courses`, `modules`, `lessons` | `POST /api/courses`, `PATCH /api/courses/:id`, `PUT /api/lessons/:id` | **PARTIALLY WORKING** | Can create courses and edit existing lesson metadata; **no UI to add/delete modules or lessons** on an existing course. |
| Batch & Enrollment management | Admin | `StaffPortal.jsx:65` | `api.mjs:446-466` | `batches`, `enrollments`, `batch_courses` | `POST/PATCH /api/batches`, `POST/DELETE .../enrollments`, `POST/DELETE .../courses` | **WORKING** | Verified by unit tests. |
| Role management | Admin | `StaffPortal.jsx:64` | `api.mjs:370, 434` | `users` | `POST /api/users` | **WORKING** | Roles are fixed at creation (`admin`, `trainer`, `trainee`); cannot be changed post-creation (`PATCH` toggles `active` only). |
| Reports & CSV exports | Admin | `ReportsExplorer.jsx:1-13`, `BatchOverview.jsx:15` | `api.mjs:542-554`, `security.mjs:89` | `attempts`, `assessments`, `batches`, `users` | `GET /api/reports/attempts.csv` | **WORKING** | Formula-injection safe CSV; UTC date-range filtering verified. |
| Analytics | Admin | `BatchOverview.jsx`, `AnalyticsChart.jsx` | `service.mjs:133-135`, `analytics.mjs` | `attempts`, `completions`, `attendance` | `GET /api/workspace`, `GET /api/learners/:id/progress` | **WORKING** | Verified against DB records. |
| Notifications (Announcements & Push) | Admin | `TrainingWorkspace.jsx`, `TrainingTools.jsx` | `training-api.mjs:33-38`, `push.mjs` | `announcements`, `announcement_reads`, `push_devices` | `POST /api/training/announcements`, `GET/POST /api/push` | **WORKING** | Important announcements trigger Web Push when devices are subscribed. |
| Activity / Audit history | Admin | `StaffPortal.jsx:72` | `service.mjs:137`, `db.mjs:37` | `audit_logs` | `GET /api/workspace` | **WORKING** | Records actor, action, entity, and JSON details. |
| Feedback & Seat requests | Admin | `StudyStudio.jsx:28-39` | `study.mjs:49-70` | `course_feedback`, `seat_requests` | `GET /api/study`, `POST /api/study/decision` | **WORKING** | Approving seat request enrolls trainee in batch. |
| Certificate management | Admin | `TrainingTools.jsx:35-65` | `learning-tools.mjs:54-68`, `study.mjs:98` | `certificates`, `spatial_awards`, `study_certificates` | `POST /api/tools/award`, `POST /api/tools/practical-award` | **WORKING** | Verified by `tests/retention.test.mjs`. |
| System settings | Admin | `StudyStudio.jsx:28-39` | `study.mjs:49-55` | `platform_settings` | `POST /api/study/support` | **WORKING** | Limited to WhatsApp support number setting (no general org branding/SMTP UI). |

---

## D. Trainer Portal (`src/StaffPortal.jsx`)

| Feature | Role | Frontend | Backend | DB Tables | Endpoints | Status | Issues / Notes |
|---|---|---|---|---|---|---|---|
| Trainer Dashboard | Trainer | `StaffPortal.jsx:63`, `BatchOverview.jsx` | `service.mjs:98-140` | `batches`, `attempts`, `completions` | `GET /api/workspace` | **WORKING** | Scoped to trainer's batches and owned courses. |
| Course creation & editing | Trainer | `StaffPortal.jsx:66, 100` | `api.mjs:467-481` | `courses`, `modules`, `lessons` | `POST /api/courses`, `PATCH /api/courses/:id`, `PUT /api/lessons/:id` | **PARTIALLY WORKING** | Same as Admin: cannot add/remove modules or lessons after creation in UI. |
| Module & Lesson management | Trainer | `StaffPortal.jsx:66, 100` | `api.mjs:467-481` | `modules`, `lessons` | `POST /api/courses`, `PUT /api/lessons/:id` | **PARTIALLY WORKING** | Preserves `media_assets` on edit; no standalone `POST /api/modules` or `DELETE /api/lessons/:id`. |
| Video management | Trainer | `StaffPortal.jsx:66, 100` | `api.mjs:478-481`, `import-courses.mjs` | `lessons`, `media_assets` | `PUT /api/lessons/:id` | **PARTIALLY WORKING** | Supports external/R2 `videoUrl` + `subtitleUrl`; no browser file upload for MP4s (CLI import only). |
| Batch & Trainee assignment | Trainer | `StaffPortal.jsx:65` | `api.mjs:461-463` | `batches`, `batch_courses`, `enrollments` | `POST /api/batches/:id/courses` | **WORKING** | Trainers can assign their courses to their batches; only Admins enroll/remove trainees. |
| Assessments & Questions | Trainer | `StaffPortal.jsx:67` | `api.mjs:494-501` | `assessments`, `questions` | `POST /api/assessments`, `PATCH /api/assessments/:id` | **PARTIALLY WORKING** | Create & publish/unpublish work; **no edit/delete UI** for assessments or individual questions. |
| Practical assignments & Grading | Trainer | `StaffPortal.jsx:67-68` | `api.mjs:523-526, 533-539` | `assignments`, `submissions` | `POST /api/assignments`, `POST /api/submissions/:id/grade` | **WORKING** | Verified by `tests/api.test.mjs` and `tests/workflow.test.mjs`. |
| Attendance & Scheduling | Trainer | `TrainingWorkspace.jsx:1-52` | `training-api.mjs:16-32`, `calendar.mjs` | `training_sessions`, `attendance` | `POST /api/training/sessions`, `PUT .../attendance`, `GET .../calendar.ics` | **PARTIALLY WORKING** | Core scheduling & attendance work; **BUG** in `calendar.mjs:10` throws `500` if `location_url` is a relative `/api/media/...` path. |
| Feedback & Learning plans | Trainer | `TrainingWorkspace.jsx`, `StudyStudio.jsx` | `training-api.mjs:44-68`, `study.mjs` | `learning_plans`, `course_feedback` | `POST /api/training/plans`, `POST .../resolve` | **WORKING** | Enforces ordered learner submission + target score verification. |
| Performance monitoring | Trainer | `BatchOverview.jsx`, `LearnerProgress.jsx` | `analytics.mjs:4-15` | `attempts`, `completions`, `attendance` | `GET /api/learners/:id/progress` | **WORKING** | Scoped to trainer's current learners. |
| Messaging & Course Q&A | Trainer | `Messages.jsx`, `LessonDiscussion.jsx` | `messaging.mjs`, `discussions.mjs` | `conversations`, `messages`, `lesson_threads`, `lesson_replies` | `/api/messaging/*`, `/api/discussions/*` | **WORKING** | Real-time SSE sync verified by E2E. |
| Reports & Exports | Trainer | `ReportsExplorer.jsx`, `evidence-report.js` | `api.mjs:542-554` | `attempts`, `batches` | `GET /api/reports/attempts.csv` | **WORKING** | Scoped to trainer's learners/batches. |

---

## E. Trainee Portal (`src/TraineePortal.jsx`)

| Feature | Role | Frontend | Backend | DB Tables | Endpoints | Status | Issues / Notes |
|---|---|---|---|---|---|---|---|
| Trainee Dashboard | Trainee | `LearningHome.jsx:1-27`, `TraineePortal.jsx` | `service.mjs:98-140` | `courses`, `completions`, `attempts`, `enrollments` | `GET /api/workspace` | **WORKING** | Verified in unit tests & E2E. |
| Course enrollment & Assigned courses | Trainee | `TraineePortal.jsx`, `StudyStudio.jsx` | `study.mjs:72-78`, `service.mjs` | `enrollments`, `batch_courses`, `seat_requests` | `GET /api/workspace`, `POST /api/study/request` | **WORKING** | Trainees access courses assigned to their enrolled batch(es). |
| Video lessons & Resume playback | Trainee | `CourseVideo.jsx:1-19`, `useLessonWatch.js:1-39`, `LecturePlayer.jsx` | `media.mjs:1-52`, `api.mjs:482-485` | `lessons`, `media_assets`, `watch_credit`, `lesson_playback`, `video_coverage` | `GET /api/media/:id`, `PUT /api/lessons/:id/(watch\|playback)`, `POST .../complete` | **WORKING** | Enforces forward-only watch, tab-switch pause, Range requests, and sequential completion. |
| Progress tracking | Trainee | `LearnerProgress.jsx`, `LearningHome.jsx` | `analytics.mjs:4-15` | `completions`, `attempts`, `submissions`, `attendance` | `GET /api/me/progress` | **WORKING** | Verified against DB records. |
| Assessments & Attempt history | Trainee | `TraineePortal.jsx` | `api.mjs:502-522` | `assessments`, `questions`, `attempts` | `POST /api/assessments/:id/start`, `POST /api/attempts/:id/submit` | **WORKING** | Server-graded; records score, errors, and elapsed seconds. |
| Assignment submissions | Trainee | `TraineePortal.jsx:76` | `api.mjs:527-532` | `assignments`, `submissions` | `PUT /api/assignments/:id/submission` | **PARTIALLY WORKING** | Works when course is present; `TraineePortal.jsx:76` lacks null guard if `courses.find(...)` is undefined. |
| Personal analytics | Trainee | `LearnerProgress.jsx`, `AnalyticsChart.jsx`, `MonthlyProgress.jsx` | `analytics.mjs:4-15`, `study.mjs` | `attempts`, `completions`, `focus_sessions` | `GET /api/me/progress`, `GET /api/study` | **WORKING** | Verified. |
| Certificates | Trainee | `StudyStudio.jsx`, `PublicTools.jsx:14-18`, `certificate.js` | `study.mjs:98-101`, `learning-tools.mjs:62-68`, `api.mjs:263` | `study_certificates`, `certificates`, `spatial_awards` | `POST /api/study/certificate`, `GET /api/verify/:code` | **PARTIALLY WORKING** | Dual certificate systems (`study_certificates` vs `certificates`); `/?certificate=` route has no back-to-home button. |
| Calendar (`.ics` & Planner) | Trainee | `LearningDesk.jsx`, `TrainingWorkspace.jsx` | `calendar.mjs:1-12` | `training_sessions` | `GET /api/training/sessions/:id/calendar.ics` | **PARTIALLY WORKING** | Planner works; `.ics` throws 500 on relative `location_url`. |
| Notifications | Trainee | `WorkspaceHeader.jsx`, `TrainingWorkspace.jsx` | `training-api.mjs:39-43`, `push.mjs` | `announcements`, `announcement_reads`, `push_devices` | `POST /api/training/announcements/:id/read`, `/api/push` | **WORKING** | Push requires browser permission + VAPID keys. |
| Notes & Bookmarks | Trainee | `TraineePortal.jsx`, `LearningDesk.jsx` | `api.mjs:486-488`, `learner-api.mjs:7-15` | `notes`, `course_bookmarks` | `PUT /api/lessons/:id/notes`, `PUT/DELETE /api/me/bookmarks/:courseId` | **WORKING** | Verified by unit tests. |
| Focus timer & Weekly goal | Trainee | `FocusTimer.jsx:1-256`, `LearningDesk.jsx` | `study.mjs:79-94`, `learner-api.mjs:16-19` | `focus_sessions`, `learner_preferences` | `POST /api/study/focus`, `PUT /api/me/learning-goal` | **WORKING** | Auto-pauses on tab switch; syncs via `keepalive`. |
| Daily streak & Leaderboard | Trainee | `StudyStudio.jsx`, `MonthlyProgress.jsx`, `TrainingTools.jsx` | `study.mjs:24-43`, `learning-tools.mjs:70-86` | `completions`, `attempts`, `spatial_runs` | `GET /api/study`, `GET /api/tools/record` | **PARTIALLY WORKING** | **Inconsistent definitions:** `study.mjs` uses UTC completions+attempts; `learning-tools.mjs` uses IST (+330m) completions+spatial_runs. |
| Trainer feedback & Learning plans | Trainee | `TrainingWorkspace.jsx`, `StudyStudio.jsx` | `training-api.mjs:54-60`, `study.mjs:95-102` | `learning_plans`, `course_feedback` | `PATCH /api/training/plans/:id`, `POST /api/study/feedback` | **WORKING** | Verified. |
| Messaging & Lesson Q&A | Trainee | `Messages.jsx`, `LessonDiscussion.jsx` | `messaging.mjs`, `discussions.mjs` | `conversations`, `messages`, `lesson_threads`, `lesson_replies` | `/api/messaging/*`, `/api/courses/:id/discussions` | **WORKING** | Real-time SSE sync verified by E2E. |
| Profile management | Trainee | `ProfileSettings.jsx:1-406`, `WelcomeBadge.jsx` | `api.mjs:312-356` | `users` | `PUT /api/me/profile`, `PUT /api/me/password` | **WORKING** | Avatar magic-byte validation + 256×256 compression + password update verified by E2E. |
| AI learning assistant | Trainee | `LessonTutor.jsx:1-201`, `Discovery.jsx:48-73` | `lesson-tutor.mjs`, `lesson-answer.mjs` | `lessons`, `media_assets` | `POST /api/lessons/:id/(explain\|quiz\|diagram)`, `POST /api/assistant/lesson` | **WORKING** | Verified by E2E & unit tests (uses rule-based fallback if no API key). |

---

## F. Additional Discovered Modules

| Module | Role | Frontend | Backend | DB Tables | Endpoints | Status | Notes |
|---|---|---|---|---|---|---|---|
| **Practical Lab (3D Print Prep)** | Trainee / Staff | `PracticalLab.jsx`, `PrintStudio.jsx` | `practical.mjs` | `practical_labs`, `practical_runs`, `practical_events`, `practical_reviews` | `GET /api/practical`, `POST .../runs`, `POST .../events`, `POST .../review` | **WORKING** | Verified by `tests/practical-lab.test.mjs`; domain is 3D printing, outside IT training scope. |
| **Spatial Lab (9×9 Voxel)** | Trainee / Staff | `SpatialLab.jsx` | `spatial.mjs`, `debrief.mjs` | `spatial_runs`, `spatial_observations`, `spatial_retention`, `spatial_awards` | `/api/practical/spatial*`, `POST /api/practical/debrief` | **WORKING** | Verified by `tests/spatial-coach.test.mjs` & `tests/debrief.test.mjs`. |
| **Lab Equipment & ML Insights** | Staff | `PracticalLab.jsx` | `lab-insights.mjs`, `practice-model.mjs` | `lab_equipment`, `lab_daily_usage`, `lab_faculty_training` | `GET /api/lab/overview`, `POST /api/lab/equipment`, `PUT /api/lab/(usage\|faculty)` | **WORKING** | Logistic regression pass-readiness prediction from `practice-model.json`. |
