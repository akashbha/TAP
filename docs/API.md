# Learnspace API

The browser and API share one origin and one port. Requests and responses use JSON except attachment and CSV downloads. There is no public signup or client-selected role.

## Authentication

POST `/api/auth/login` with `{ "email": "...", "password": "..." }`. A successful response returns `{ "user": {...}, "csrf": "..." }` and an HttpOnly `learnspace_session` cookie. Store the CSRF value in memory and send it as `X-CSRF-Token` on every authenticated POST, PUT, PATCH and DELETE. Use `Content-Type: application/json`. GET `/api/auth/me` restores the user and CSRF value. POST `/api/auth/logout` revokes the session and clears the cookie.

Authentication is stored in SQLite with a hashed random session token. Passwords use salted scrypt. Sessions expire after 24 hours. Login failures are rate limited per email/IP pair. Production sessions use Secure cookies and need HTTPS. Roles and batch scopes are checked on every relevant server request.

## Routes

| Method | Path | Access / purpose |
| --- | --- | --- |
| GET | `/api/health` | Public liveness |
| GET | `/api/public-config` | Public demo-login visibility |
| GET | `/api/workspace` | Role-specific, scoped dashboard records |
| POST | `/api/users` | Admin: name, email, password, role |
| PATCH | `/api/users/:id` | Admin: name and/or active state; roles remain fixed |
| POST | `/api/users/:id/password` | Admin password reset; revokes all target sessions |
| POST | `/api/batches` | Admin: name, trainerId or null, startsOn |
| PATCH | `/api/batches/:id` | Admin: name, trainerId and/or status |
| POST | `/api/batches/:id/enrollments` | Admin: userId of an active trainee |
| DELETE | `/api/batches/:id/enrollments/:userId` | Admin: revoke batch enrollment, retain history |
| POST | `/api/batches/:id/courses` | Admin or assigned trainer/course owner: courseId |
| DELETE | `/api/batches/:id/courses/:courseId` | Admin: revoke batch course assignment |
| POST | `/api/courses` | Staff: title, category, description, color, published, modules |
| PATCH | `/api/courses/:id` | Admin or owner: title, description, published |
| PUT | `/api/lessons/:id` | Admin or course owner: title, videoUrl, content |
| POST | `/api/lessons/:id/complete` | Enrolled trainee; ordered, idempotent completion |
| PUT | `/api/lessons/:id/notes` | Enrolled trainee: content; private to that trainee/lesson |
| POST | `/api/assessments` | Admin or course owner: title, courseId, passScore, published, questions |
| PATCH | `/api/assessments/:id` | Admin or course owner: published |
| POST | `/api/assessments/:id/start` | Enrolled trainee; returns questions without the answer key |
| POST | `/api/attempts/:id/submit` | Owning trainee: answers array; server calculates all result fields |
| GET | `/api/attempts/:id` | Owner or authorised staff; explanations after submission only |
| DELETE | `/api/attempts/:id` | Owner: abandon an unsubmitted attempt |
| POST | `/api/assignments` | Admin or course owner: courseId, title, brief, dueOn, maxScore |
| PUT | `/api/assignments/:id/submission` | Enrolled trainee: response, optional file, removeAttachment |
| POST | `/api/submissions/:id/grade` | Admin or batch-authorised trainer: score, feedback |
| GET | `/api/submissions/:id/file` | Owner or authorised staff; attachment download |
| GET | `/api/reports/attempts.csv?batchId=...` | Admin or assigned trainer; scoped, spreadsheet-safe CSV |

## Content formats

A course uses `modules: [{title, lessons: [{title, videoUrl, content}]}]`. Create 1–12 modules with 1–25 lessons each. `color` is `lime`, `coral` or `lavender`, selecting bundled artwork. Course publication and batch assignment are both required for trainee access.

An assessment uses `questions: [{prompt, options: [a,b,c,d], correctIndex: 0, explanation}]`. It accepts 1–50 questions, four distinct options each, and a 0–100 pass percentage. Answers are ordered zero-based option indices. Scores, correct/error counts and elapsed seconds are calculated on the server; client score/time fields are ignored. Existing questions are immutable through the API so historical attempt interpretation stays consistent. Open attempts expire after two hours. Starting again resumes an unexpired open attempt; leaving abandons it.

An attachment is `file: {name, base64}`. Maximum decoded size is 10 MB. Supported extensions are PDF, TXT, DOC/DOCX, CSV/XLSX, PNG and JPEG. Files are stored in SQLite and served as authenticated downloads, never public paths. Omit `file` to retain an existing attachment; use `removeAttachment: true` to remove it. Graded submissions cannot be edited by trainees. Scores for assignments are raw marks out of `maxScore`; assessment chart scores are percentages.

Status codes: 400 validation, 401 unauthenticated, 403 forbidden or invalid CSRF/origin, 404 missing, 409 conflicting state, 413 excessive request, 415 incorrect content type, 429 login limit. Responses contain a plain `error` message. SQL statements use bound parameters and multi-record mutations use transactions. Management operations write an audit event without passwords or session tokens.


## Sessions, attendance, batch updates and learning plans (extension 002)

All endpoints require an authenticated session. Writes also require the existing CSRF header and origin checks. Workspace responses include a `training` object with `sessions`, `plans`, `announcements` and `summary`. Trainers are scoped to assigned batches; trainees receive their own attendance and plans only.

| Method and path | Role | Payload / behaviour |
| --- | --- | --- |
| POST /api/training/sessions | Admin, trainer | `batchId`, optional assigned `courseId`, `title`, `description`, ISO `startsAt`, integer `durationMinutes` (1-480), optional HTTP(S) `locationUrl` |
| PUT /api/training/sessions/:id/attendance | Admin, assigned trainer | `records: [{userId,status,note}]`, unique active enrolled trainees; statuses present/late/absent/excused; available once session starts; transactional upsert |
| POST /api/training/announcements | Admin, assigned trainer | `batchId`, `title`, `message`, `priority` normal/important |
| POST /api/training/announcements/:id/read | Batch member/staff | Idempotently marks the update read for the current viewer |
| POST /api/training/plans | Admin, assigned trainer | `userId` (active trainee), assigned published `courseId`, `title`, `instructions`, ISO-date `dueOn`, optional integer `targetScore` 1-100; target requires a published assessment |
| PATCH /api/training/plans/:id | Owning trainee | `status: in_progress` from assigned, then `status: submitted` with non-empty `note`; cannot self-resolve |
| POST /api/training/plans/:id/resolve | Admin, assigned trainer | Non-empty `reviewNote`; plan must be submitted; score target needs a qualifying course attempt started after assignment; stores evidence attempt ID |
| GET /api/reports/attempts.csv | Admin, trainer | Optional `batchId`, `courseId`, inclusive UTC ISO-date `from`/`to`, case-insensitive `q` matching trainee or assessment; access remains scoped |

Attendance summary excludes excused and unmarked rows. New-feature writes create audit events. Session/announcement reads and individual learning plans never return unrelated-batch records. Existing databases acquire additive tables on restart without reseeding.


## Personal learning and calendar export (extension 003)

All routes use the existing authenticated cookie, write-CSRF and origin rules. Personal write routes require trainee role and use the session user ID; client-supplied user IDs do not change the target account.

| Method and path | Behaviour |
| --- | --- |
| PUT /api/me/bookmarks/:courseId | Save a published, currently enrolled course; idempotent per learner/course |
| DELETE /api/me/bookmarks/:courseId | Remove only the current learner's saved entry, including an entry whose course access was revoked |
| PUT /api/me/learning-goal | `{weeklyLessonGoal: 1..50}` integer; persisted per learner; default target 5 |
| GET /api/training/sessions/:id/calendar.ics | Authenticated batch member, assigned trainer or admin; attachment is an escaped/folded UTF-8 iCalendar event with UTC start/end and optional meeting URL |

Trainee workspace includes `learning: {bookmarkedCourseIds, weeklyGoal: {target, completed, weekStart, weekEnd}}`. Saved IDs are filtered by current course access. Week boundaries are Monday 00:00 UTC through the next Monday, exclusive. A lesson completion has a unique user/lesson key and counts once. The planner is derived from authorised assignments, submissions, plans and sessions; there is no separate fake to-do database.

Appearance is a browser setting using `learnspace.appearance`; it is not stored by these APIs. No external calendar invitations or messages are sent.


## Individual progress

- GET /api/me/progress — trainee’s current published assigned courses, modules, attempts, submissions, attendance and plans.
- GET /api/learners/:id/progress — admin/assigned trainer; constructed from caller’s scoped workspace.
- GET /api/me/attempts.csv — own CSV only, optional courseId/assessmentId/from/to filters.
- GET /api/reports/attempts.csv — supports userId and assessmentId in addition to batch/course/UTC dates/search; filters retain authorisation checks.

## Authenticated media

- GET or HEAD /api/media/:id — cookie-authenticated course access, supports a single bytes Range (206 or 416), private/no-store, streams file without loading it into memory.
- GET /api/media/:id/captions.vtt — authorised SRT → WebVTT conversion; source paths are never serialized.
- PUT /api/lessons/:id/playback — trainee only, JSON position/duration in seconds, private per lesson; no completion side effect.

## Messaging

- GET /api/messaging — current contacts, accessible direct/batch conversations, previews and own unread counts.
- POST /api/messaging/direct — recipientId; returns existing/new two-person conversation.
- POST /api/messaging/batches/:id — obtains a batch room under current batch permissions.
- GET /api/messaging/conversations/:id/messages — latest 50 ascending; optional before cursor for older pages or after cursor for up to100 new messages. Response has hasMore and readThrough for direct receipts.
- POST /api/messaging/conversations/:id/messages — text (1–4000 chars), clientId (idempotency reference). Server supplies sender/time, caps30 sends/minute.
- PUT /api/messaging/conversations/:id/read — lastMessageId must belong to this conversation. Monotonic read cursor.

Private participants are enforced even for admins. Batch access and direct-contact eligibility are rechecked for each operation. Unsafe routes require existing cookie/CSRF/origin controls. Chat content is not copied into audit logs; only message.sent action/conversation identity is audited.
