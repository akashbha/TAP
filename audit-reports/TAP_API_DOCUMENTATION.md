# TAP — Complete API Documentation

All API routes are served under `/api/*` by `server/api.mjs` (and sub-routers). Unsafe methods (`POST`, `PUT`, `PATCH`, `DELETE`) require `Content-Type: application/json`, same-origin `Origin`/`Host`, `Sec-Fetch-Site !== 'cross-site'`, and (when authenticated) `X-CSRF-Token` matching the session's CSRF token (`server/api.mjs:104-111, 295`). Unknown `/api/*` routes hit the auth check (`api.mjs:294`) and return `401` when unauthenticated or `404` when authenticated.

---

## 1. Public & Health Endpoints

| Method | Route | Purpose | Role / Auth | Request / Response | Status Codes | Tables | Source |
|---|---|---|---|---|---|---|---|
| `GET` | `/api/health` | Health & telemetry metrics | Public | Resp: `{status, database, uptimeSeconds, totalRequests, apiRequests, statusBuckets, avgDurationMs, maxDurationMs, errorsCaptured, sseConnections, memoryMb, errorTracking}` | `200` | `users` (ping) | `api.mjs:112`, `telemetry.mjs` |
| `GET` | `/api/discovery` | Public catalog, batches, WhatsApp config | Public | Resp: `{courses, batches, whatsapp}` | `200` | `courses`, `batches`, `platform_settings` | `api.mjs:113`, `study.mjs:1-15` |
| `GET` | `/api/public-config` | Client feature flags | Public | Resp: `{demoMode, emailConfigured, emailProvider, requireVerifiedEmail}` | `200` | — | `api.mjs:114` |
| `GET` | `/api/upcoming-batches` | Upcoming batches list | Public | Resp: `{batches}` | `200` | `batches` | `api.mjs:264` |
| `GET` | `/api/verify/:code` | Verify certificate/award code | Public | Resp: `{certificate}` or `404` | `200`, `404` | `certificates`, `spatial_awards`, `users`, `courses` | `api.mjs:263` |
| `POST` | `/api/assistant/public` | Guest Ask TAP chatbot | Public (30/15m IP limit) | Body: `{question}` / Resp: `{answer, provider, model, courses, batches}` | `200`, `400`, `429` | `courses`, `batches` | `api.mjs:265`, `lesson-answer.mjs:114` |

---

## 2. Authentication & Invitations

| Method | Route | Purpose | Role / Auth | Request / Response | Status Codes | Tables | Source |
|---|---|---|---|---|---|---|---|
| `POST` | `/api/auth/login` | Sign in with email/password | Public (10/15m IP+email) | Body: `{email, password}` / Sets `HttpOnly` cookie, Resp: `{user, csrf}` | `200`, `401`, `403`, `429` | `users`, `sessions`, `access_history`, `rate_limits` | `api.mjs:115-130` |
| `POST` | `/api/auth/register` | Trainee self-registration | Public (10/15m IP) | Body: `{name, email, password, role?}` / Resp: `{user, csrf, verificationSent}` | `201`, `400`, `403`, `409`, `429` | `users`, `auth_tokens`, `sessions`, `email_deliveries` | `api.mjs:131-156` |
| `POST` | `/api/auth/verify-email` | Verify email token | Public | Body: `{token}` / Resp: `{ok, user}` | `200`, `400`, `404`, `410` | `auth_tokens`, `users` | `api.mjs:157-173` |
| `POST` | `/api/auth/verification/resend` | Resend verification link | Public or Auth | Body: `{email?}` / Resp: `{ok, sent}` | `200`, `429` | `users`, `auth_tokens`, `email_deliveries` | `api.mjs:269-293` |
| `POST` | `/api/auth/forgot-password` | Request reset link | Public (10/15m IP, 5/15m addr) | Body: `{email}` / Resp: `{ok:true, message}` | `200`, `429` | `users`, `auth_tokens`, `email_deliveries` | `api.mjs:174-189` |
| `GET` | `/api/auth/reset-password/validate` | Check reset token validity | Public (`?token=`) | Resp: `{valid, email}` | `200`, `400`, `404`, `410` | `auth_tokens` | `api.mjs:190-199` |
| `POST` | `/api/auth/reset-password` | Complete password reset | Public (10/15m IP) | Body: `{token, password}` / Revokes all sessions + SSE | `200`, `400`, `404`, `410`, `429` | `auth_tokens`, `users`, `sessions`, `access_history` | `api.mjs:200-221` |
| `GET` | `/api/auth/me` | Restore active session | Any Auth | Resp: `{user, csrf}` | `200`, `401` | `sessions`, `users` | `api.mjs:300` |
| `POST` | `/api/auth/logout` | Sign out & revoke session | Any Auth | Clears cookie, revokes SSE | `200`, `401`, `403` | `sessions`, `access_history` | `api.mjs:301` |
| `GET` | `/api/invitations/preview` | Preview cohort/staff invite | Public (`?token=`) | Resp: `{invitation}` | `200`, `404`, `409`, `410` | `invitations`, `batches` | `api.mjs:222-230` |
| `POST` | `/api/invitations/accept` | Accept invite & activate | Public (10/15m IP) | Body: `{token, name?, password}` / Sets cookie | `201`, `400`, `409`, `410`, `429` | `invitations`, `users`, `enrollments`, `batches`, `sessions` | `api.mjs:231-262` |
| `GET` | `/api/invitations` | List invitations & mailer status | `admin` | Resp: `{invitations, mailer}` | `200`, `403` | `invitations`, `batches`, `users` | `api.mjs:375-378` |
| `POST` | `/api/invitations` | Create & send invitation | `admin` | Body: `{email, name?, role, batchId?}` | `201`, `400`, `409` | `invitations`, `email_deliveries` | `api.mjs:379-402` |
| `POST` | `/api/invitations/:id/resend` | Rotate token & resend invite | `admin` | Resp: `{invitation}` | `200`, `404`, `409` | `invitations`, `email_deliveries` | `api.mjs:404-421` |
| `DELETE` | `/api/invitations/:id` | Revoke pending invitation | `admin` | Resp: `{ok:true}` | `200`, `404`, `409` | `invitations` | `api.mjs:422-433` |

---

## 3. Workspace, Profile, Users, Batches & Reports

| Method | Route | Purpose | Role / Auth | Request / Response | Status Codes | Tables | Source |
|---|---|---|---|---|---|---|---|
| `GET` | `/api/events` | Real-time SSE stream | Any Auth | `text/event-stream` (`connected`, `workspace.updated`, etc.) | `200`, `401` | `sessions` | `api.mjs:297`, `realtime.mjs` |
| `GET` | `/api/workspace` | Role-scoped dashboard payload | Any Auth | Resp: full workspace object | `200`, `401` | All core & training tables | `api.mjs:311`, `service.mjs:98` |
| `PUT` | `/api/me/profile` | Update own profile & avatar | Any Auth | Body: `{name, headline, bio, phone, location, timezone, department, learningGoals, skills, linkedinUrl, portfolioUrl, avatarUrl?}` | `200`, `400` | `users` | `api.mjs:312-338` |
| `PUT` | `/api/me/password` | Change own password | Any Auth (10/15m) | Body: `{currentPassword, newPassword}` | `200`, `400`, `403`, `429` | `users`, `sessions` | `api.mjs:339-356` |
| `POST` | `/api/users` | Create user account | `admin` | Body: `{name, email, password, role}` | `201`, `400`, `409` | `users`, `audit_logs` | `api.mjs:370-374` |
| `PATCH` | `/api/users/:id` | Activate/deactivate user | `admin` | Body: `{active}` | `200`, `400`, `409` | `users`, `sessions`, `audit_logs` | `api.mjs:434-441` |
| `POST` | `/api/users/:id/password` | Admin reset user password | `admin` | Body: `{password}` | `200`, `400`, `404` | `users`, `sessions`, `audit_logs` | `api.mjs:442-445` |
| `POST` | `/api/batches` | Create training batch | `admin` | Body: `{name, trainerId?, startsOn, status?}` | `201`, `400` | `batches`, `audit_logs` | `api.mjs:446-449` |
| `PATCH` | `/api/batches/:id` | Update batch | `admin` | Body: `{name?, trainerId?, startsOn?, status?}` | `200`, `400`, `404` | `batches`, `audit_logs` | `api.mjs:450-453` |
| `POST` | `/api/batches/:id/enrollments` | Enroll trainee in batch | `admin` | Body: `{userId}` | `201`, `400`, `409` | `enrollments`, `audit_logs` | `api.mjs:454-457` |
| `DELETE` | `/api/batches/:id/enrollments/:uid` | Remove trainee from batch | `admin` | Resp: `{ok:true}` | `200`, `404` | `enrollments`, `audit_logs` | `api.mjs:458-460` |
| `POST` | `/api/batches/:id/courses` | Assign course to batch | `admin`, `trainer` | Body: `{courseId}` | `201`, `403`, `409` | `batch_courses`, `audit_logs` | `api.mjs:461-463` |
| `DELETE` | `/api/batches/:id/courses/:cid` | Unassign course from batch | `admin` | Resp: `{ok:true}` | `200`, `404` | `batch_courses`, `audit_logs` | `api.mjs:464-466` |
| `GET` | `/api/me/progress` | Trainee progress detail | `trainee` | Resp: `progressDetail()` | `200`, `403` | `completions`, `attempts`, `submissions`, `attendance` | `api.mjs:540`, `analytics.mjs` |
| `GET` | `/api/learners/:id/progress` | Staff view of one trainee | `admin`, `trainer` | Resp: `progressDetail()` | `200`, `403`, `404` | `completions`, `attempts`, `submissions`, `attendance` | `api.mjs:541`, `analytics.mjs` |
| `GET` | `/api/reports/attempts.csv` | Export filtered attempts CSV | `admin`, `trainer` | Query: `batchId`, `courseId`, `from`, `to`, `q` | `200`, `400`, `403` | `attempts`, `assessments`, `batches`, `users` | `api.mjs:542-554` |
| `GET` | `/api/me/attempts.csv` | Export own attempts CSV | `trainee` | `text/csv` attachment | `200`, `403` | `attempts`, `assessments` | `api.mjs:542-554` |

---

## 4. Courses, Media, Assessments, Assignments & AI Tutor

| Method | Route | Purpose | Role / Auth | Request / Response | Status Codes | Tables | Source |
|---|---|---|---|---|---|---|---|
| `POST` | `/api/courses` | Create course + modules + lessons | `admin`, `trainer` | Body: `{title, category, description, published, modules}` | `201`, `400` | `courses`, `modules`, `lessons` | `api.mjs:467-472` |
| `PATCH` | `/api/courses/:id` | Update course metadata/publish | `admin`, `trainer` (owner) | Body: `{title?, category?, description?, published?}` | `200`, `403`, `404` | `courses` | `api.mjs:473-477` |
| `PUT` | `/api/lessons/:id` | Update lesson title/video/notes | `admin`, `trainer` (owner) | Body: `{title, videoUrl, subtitleUrl?, content}` | `200`, `403`, `404` | `lessons` | `api.mjs:478-481` |
| `POST` | `/api/lessons/:id/complete` | Mark lesson complete | `trainee` | Checks order & `watch_credit` | `200`, `403`, `409` | `completions`, `watch_credit` | `api.mjs:482-485` |
| `PUT` | `/api/lessons/:id/notes` | Save personal lesson notes | `trainee` | Body: `{content}` | `200`, `403` | `notes` | `api.mjs:486-488` |
| `POST` | `/api/lessons/:id/explain` | AI Study Tutor explanation | Any Auth (`courseAccess`, 45/15m) | Body: `{mode, prompt?}` | `200`, `403`, `429` | `lessons`, `media_assets` | `api.mjs:489-493`, `lesson-tutor.mjs` |
| `POST` | `/api/lessons/:id/quiz` | AI practice quiz generator | Any Auth (`courseAccess`, 45/15m) | Body: `{topic?, count?}` | `200`, `403`, `429` | `lessons`, `media_assets` | `api.mjs:489-493`, `lesson-tutor.mjs` |
| `POST` | `/api/lessons/:id/diagram` | AI architecture diagram generator | Any Auth (`courseAccess`, 45/15m) | Body: `{topic?}` | `200`, `403`, `429` | `lessons`, `media_assets` | `api.mjs:489-493`, `lesson-tutor.mjs` |
| `POST` | `/api/assistant/lesson` | Scoped Ask TAP chatbot | Any Auth | Body: `{question}` | `200`, `400` | `courses`, `lessons`, `media_assets` | `api.mjs:298`, `lesson-answer.mjs` |
| `GET`/`HEAD` | `/api/media/:id` | Stream local MP4 with Range | Any Auth (`courseAccess`) | `206 Partial Content` / `416` / `404` | `200`, `206`, `403`, `404`, `416` | `media_assets`, `lessons` | `media.mjs:25-52` |
| `GET`/`HEAD` | `/api/media/:id/captions.vtt` | Serve SRT converted to WebVTT | Any Auth (`courseAccess`) | `text/vtt` | `200`, `403`, `404` | `media_assets` | `media.mjs:25-27` |
| `GET`/`PUT` | `/api/lessons/:id/watch` | Read/sync anti-skip watch frontier | `trainee` | Body: `{frontier, duration}` | `200`, `409` | `watch_credit`, `media_assets` | `media.mjs:10-24` |
| `PUT` | `/api/lessons/:id/playback` | Save resume position & coverage | `trainee` | Body: `{positionSeconds, durationSeconds, ranges?}` | `200`, `400` | `lesson_playback`, `video_coverage` | `media.mjs:30-34` |
| `POST` | `/api/assessments` | Create assessment + questions | `admin`, `trainer` | Body: `{courseId, title, passScore, published, questions}` | `201`, `400`, `403` | `assessments`, `questions` | `api.mjs:494-498` |
| `PATCH` | `/api/assessments/:id` | Publish/update assessment | `admin`, `trainer` | Body: `{published?, title?, passScore?}` | `200`, `403`, `404` | `assessments` | `api.mjs:499-501` |
| `POST` | `/api/assessments/:id/start` | Start timed attempt | `trainee` | Resp: `{attempt, questions}` (no answer key) | `201`, `403`, `409` | `attempts`, `questions` | `api.mjs:502-508` |
| `GET`/`DELETE` | `/api/attempts/:id` | Inspect or abandon active attempt | `trainee` | Resp: `{attempt, questions}` | `200`, `403`, `404` | `attempts` | `api.mjs:509-516` |
| `POST` | `/api/attempts/:id/submit` | Submit answers & grade server-side | `trainee` | Body: `{answers}` / Resp: `{attempt}` | `200`, `400`, `409` | `attempts`, `questions` | `api.mjs:517-522` |
| `POST` | `/api/assignments` | Create practical assignment | `admin`, `trainer` | Body: `{courseId, title, brief, dueOn, maxScore}` | `201`, `400`, `403` | `assignments` | `api.mjs:523-526` |
| `PUT` | `/api/assignments/:id/submission` | Submit assignment + file (<=10MB) | `trainee` | Body: `{response, fileName?, fileType?, fileData?}` | `200`, `400`, `403` | `submissions` | `api.mjs:527-532` |
| `POST` | `/api/submissions/:id/grade` | Grade trainee submission | `admin`, `trainer` | Body: `{score, feedback}` | `200`, `400`, `403` | `submissions` | `api.mjs:533-536` |
| `GET` | `/api/submissions/:id/file` | Download submission attachment | Owner / Staff | Binary blob with safe headers | `200`, `403`, `404` | `submissions` | `api.mjs:537-539` |

---

## 5. Training Operations, Study Tools, Messaging, Q&A & Labs

| Prefix / Route | Purpose | Role / Auth | DB Tables | Source |
|---|---|---|---|---|
| `POST /api/training/sessions` | Schedule live session | `admin`, `trainer` | `training_sessions` | `training-api.mjs:16-25` |
| `GET /api/training/sessions/:id/calendar.ics` | Download `.ics` invite (**Bug:** relative URL crash) | `batchAccess` | `training_sessions` | `calendar.mjs:1-12` |
| `PUT /api/training/sessions/:id/attendance` | Mark attendance (`present`/`late`/`absent`/`excused`) | `admin`, `trainer` | `attendance` | `training-api.mjs:26-32` |
| `POST /api/training/announcements` & `/:id/read` | Broadcast & mark read | Staff / `batchAccess` | `announcements`, `announcement_reads` | `training-api.mjs:33-43` |
| `POST /api/training/plans`, `PATCH /:id`, `POST /:id/resolve` | Learning plan workflow | Staff / `trainee` | `learning_plans`, `attempts` | `training-api.mjs:44-68` |
| `PUT/DELETE /api/me/bookmarks/:courseId`, `PUT /api/me/learning-goal` | Bookmarks & weekly goal | `trainee` | `course_bookmarks`, `learner_preferences` | `learner-api.mjs:7-19` |
| `GET /api/study`, `POST /api/study/(support\|deadline\|decision\|request\|focus\|certificate\|feedback)` | Study studio, focus timer, seat requests, feedback | Mixed by action | `focus_sessions`, `study_certificates`, `course_feedback`, `seat_requests`, `platform_settings` | `study.mjs:32-102` |
| `POST /api/tools/(ask\|award\|practical-award\|board)`, `GET /api/tools/record` | Course search, certificates, streaks, leaderboard | Mixed (`courseAccess` / Staff) | `certificates`, `spatial_awards`, `board_settings`, `video_coverage` | `learning-tools.mjs:36-86` |
| `GET/POST/DELETE /api/push` | Web Push VAPID keys & device registration | Any Auth | `push_keys`, `push_devices` | `push.mjs:9-15` |
| `GET /api/courses/:id/discussions`, `POST .../discussions`, `POST /api/discussions/:id/replies`, `PATCH/DELETE` | Threaded lesson Q&A & moderation | `courseAccess` / Moderator | `lesson_threads`, `lesson_replies` | `discussions.mjs:87-193` |
| `GET /api/messaging`, `POST /direct`, `PUT /pin`, `POST /batches/:id`, `GET/POST /conversations/:id/messages`, `PUT .../read` | Direct & batch messaging | Any Auth (scoped) | `conversations`, `messages`, `conversation_reads`, `message_pins` | `messaging.mjs:32-73` |
| `GET /api/practical`, `POST /enable`, `POST /runs`, `GET /runs/:id`, `POST /runs/:id/events`, `POST /runs/:id/review` | 3D print practical lab | Mixed | `practical_labs`, `practical_runs`, `practical_events`, `practical_reviews` | `practical.mjs:131-176` |
| `GET/POST /api/practical/spatial*`, `POST /api/practical/debrief` | 9×9 voxel lab & Gemini debrief | Mixed | `spatial_runs`, `spatial_observations`, `spatial_retention` | `spatial.mjs:41-88`, `debrief.mjs` |
| `GET /api/lab/overview`, `POST /equipment`, `PUT /(usage\|faculty)` | Lab utilization & ML readiness | `admin`, `trainer` | `lab_equipment`, `lab_daily_usage`, `lab_faculty_training` | `lab-insights.mjs:99-145` |

### Unused / Duplicated / Disconnected Endpoints
- **Unused server module:** `server/grading.mjs` is never imported anywhere.
- **Duplicate certificate/leaderboard/streak systems:** `/api/study/certificate` (`study_certificates`) vs `/api/tools/award` (`certificates`), and `study.mjs` UTC streaks/completion-points vs `learning-tools.mjs` IST streaks/spatial-points.
- **Incomplete pin authorization:** `PUT /api/messaging/pin` (`messaging.mjs:47-52`) allows any conversation member to unpin any message and skips `integer()` validation on `body.id`.
