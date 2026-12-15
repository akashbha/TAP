# TAP — Video Storage, Database & Training Analytics Audit

---

## 1. Video Courses & Storage Audit (Section 6)

### 1.1 Where Videos Are Stored & Delivery Architecture
TAP supports three distinct video/lecture modes:
1. **Cloudflare R2 Public Bucket (Production / `render.yaml:19`):** `R2_PUBLIC_URL=https://pub-0ba9841285ff4a6e9e663febfd599df6.r2.dev`. On startup (`server/index.mjs:78-79`), `importR2Catalog` links `lessons.video_url` and `lessons.subtitle_url` directly to public R2 HTTPS URLs. Verified live via `HEAD` request: `200 OK`, `Content-Length: 38691261`, `Accept-Ranges: bytes`.
2. **Local Windows Disk (`C:\Docker Course` / `LOCAL_COURSE_ROOT`):** Verified present on developer machine (`Test-Path "C:\Docker Course"` = `True`). When `R2_PUBLIC_URL` is unset, `importLocalCourses` (`server/import-courses.mjs:21-99`) stores absolute filesystem paths in `media_assets.source_path` and `media_assets.subtitle_path`, and sets `lessons.video_url = /api/media/<assetId>`.
3. **Seeded Fixtures & External CS Tracks:**
   - `server/fixtures.mjs:1-5`: 3 sample courses (12 modules, 32 lessons) pointing to MDN's public CC0 MP4 (`interactive-examples.mdn.mozilla.net`).
   - `server/cs-tracks.mjs:1-54`: 3 CS courses (9 modules, 9 lessons) with external YouTube/MIT/Harvard URLs in `lecture_references` (no `video_url`).

### 1.2 Catalog Counts & Missing R2 Modules
- **Local Catalog (`docs/local-course-catalog.json`):** 4 DevOps courses, **20 modules, 147 lessons** (147 videos, 147 subtitles).
- **R2 Catalog (`server/r2-catalog.json`):** 4 DevOps courses, **18 modules, 121 lessons** (121 videos, 121 subtitles). **26 lessons (modules 19–20 from the local catalog) are omitted from `server/r2-catalog.json`.**
- **Live Render `/api/discovery`:** Reports **7 published courses** (3 fixture courses + 4 R2 courses; the 3 CS tracks are skipped because `demoMode` is `false` when `NODE_ENV=production`).

### 1.3 Video Technical Controls Audit
| Control | Implementation & Evidence | Status |
|---|---|---|
| **Duration Calculation** | Local `media_assets`: pure-JS ISO BMFF `moov/mvhd` parser (`server/mp4-duration.mjs:1-29`) verified against client `duration` within `0.5s` (`server/media.mjs:18`). R2/external: trusts client `duration` in `(0, 86400]` (`media.mjs:19`). | **Working** |
| **Subtitles** | Local: `media.mjs:25-27` converts `.srt` -> `WEBVTT` on the fly. R2: `import-courses.mjs:12, 70-80` converts `.srt` -> `.vtt` and links `lessons.subtitle_url`. **Gap:** R2 lessons delete `media_assets` rows (`import-courses.mjs:84`), so server-side AI caption reading (`lesson-tutor.mjs:248-255`) gets no captions for R2 courses. | **Partial** |
| **HTTP Range Requests** | Local `/api/media/:id`: `byteRange()` (`media.mjs:37-52`) returns `206 Partial Content`, `Accept-Ranges: bytes`, `416` on invalid ranges. R2: natively supports `Accept-Ranges: bytes` (verified `200` HEAD). | **Working** |
| **Access Restriction** | Local `/api/media/:id` enforces session + `courseAccess` (`media.mjs:26`, `api.mjs:294`). **R2 caveat:** R2 uses a Public Development URL (`pub-*.r2.dev`), so direct R2 URLs are publicly readable if someone extracts the URL from network devtools. | **Local: Strict / R2: Public URL** |
| **Playback, Resume & Skip Prevention** | `src/useLessonWatch.js:14-39` blocks seeking past `frontier + 0.05`, pauses on `visibilitychange` (tab switch), syncs `PUT /api/lessons/:id/watch` (server caps advance at `min(40s, elapsed*2 + 0.5s)` at `media.mjs:21`) and `PUT /api/lessons/:id/playback` for resume. | **Working** |
| **Completion Validation** | `POST /api/lessons/:id/complete` (`api.mjs:482-485`) enforces sequential order and `watch_credit.frontier >= duration - 0.05`. | **Working** |
| **Missing File Handling** | Local missing video returns `404` (`media.mjs:45`); missing caption returns `404` (`media.mjs:27`); AI caption reads fail gracefully (`catch(()=>'')`). | **Working** |
| **Survives Redeployment?** | R2-hosted 121 videos survive (`r2-catalog.json` re-links on boot). Local-only `C:\Docker Course` videos do **not** work when laptop is off or on Render. | **R2: Yes / Local: No** |
| **Redistribution Permissions** | Not documented in repository (`docs/` contains no license/redistribution clearance for third-party DevOps videos). | **Not Documented** |

---

## 2. Database Audit (Section 7)

### 2.1 Engine, Location & Configuration
- **Engine:** Built-in Node.js SQLite (`import { DatabaseSync } from 'node:sqlite'`, `server/db.mjs:1`).
- **Location:** `process.env.DATABASE_PATH || resolve(projectRoot, 'data/learnspace.db')` (`server/db.mjs:6`). Local file size observed: `815,104` bytes.
- **Pragmas (`server/db.mjs:8-9`):** `PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;`.
- **Migrations (`server/db.mjs:10-35`, `server/schema.sql:1-259`):** Runs `schema.sql` (schema versions 1–9), `practical.sql`, `lab-schema.sql` idempotently on startup, plus additive `ALTER TABLE` checks for `users` (14 profile/verification columns) and `lessons.subtitle_url`.
- **Transactions (`server/db.mjs:36`):** Explicit `BEGIN IMMEDIATE` / `COMMIT` / `ROLLBACK` helper used for multi-step writes (course creation, attendance, registration, password reset, course import).

### 2.2 Complete Table Inventory (42 Tables)
- **Core & Auth (`schema.sql`):** `schema_migrations`, `users`, `sessions`, `auth_tokens`, `invitations`, `email_deliveries`, `rate_limits`, `access_history`, `audit_logs`, `platform_settings`.
- **Courses & Batches (`schema.sql`):** `batches`, `enrollments`, `courses`, `batch_courses`, `modules`, `lessons`, `lecture_references`, `media_assets`, `completions`, `notes`, `course_bookmarks`, `learner_preferences`.
- **Assessments & Assignments (`schema.sql`):** `assessments`, `questions`, `attempts`, `assessment_deadlines`, `assignments`, `submissions`.
- **Training & Engagement (`schema.sql`):** `training_sessions`, `attendance`, `announcements`, `announcement_reads`, `learning_plans`, `lesson_playback`, `watch_credit`, `focus_sessions`, `study_certificates`, `course_feedback`, `seat_requests`.
- **Messaging & Q&A (`schema.sql`):** `conversations`, `messages`, `conversation_reads`, `lesson_threads`, `lesson_replies`.
- **Practical, Spatial, Push & Certs (`practical.sql` & `lab-schema.sql`):** `practical_labs`, `practical_runs`, `practical_events`, `practical_reviews`, `spatial_runs`, `spatial_observations`, `spatial_retention`, `spatial_awards`, `video_coverage`, `certificates`, `board_settings`, `push_keys`, `push_devices`, `message_pins`, `lab_equipment`, `lab_daily_usage`, `lab_faculty_training`.

### 2.3 Production Persistence Analysis (Render)
| Event on Render Free Tier | Does Production Data Survive? | Evidence |
|---|---|---|
| **In-process activity** | **Yes** | Data writes to container's `./data/learnspace.db` while process is alive. |
| **Render sleep & wake-up** | **No (High risk of wipe)** | Render Free Web Services spin down after 15m inactivity and spin up fresh containers from the build image; `render.yaml` has no persistent disk (`disk:` is not supported on `plan: free`). |
| **Application restart / crash** | **Depends** | Same container restart may retain tmpfs; container replacement wipes it. |
| **New deployment / GitHub push** | **No (100% wiped)** | Every deploy builds a new container and runs `seed.mjs --demo && index.mjs --demo` against a fresh filesystem. |
| **Manual confirmation needed** | Render Dashboard | Confirm exact container recycle behavior and whether any paid disk was manually attached outside `render.yaml`. |

**Simplest $0 Persistence Recommendation:** Migrate `server/db.mjs` to **PostgreSQL on Neon or Supabase** (free tiers, persistent cloud DB) or **Turso (libSQL)** so SQLite-like state survives Render Free Tier container recycles.

### 2.4 Complete Mermaid ER Diagram
```mermaid
erDiagram
  users ||--o{ sessions : owns
  users ||--o{ auth_tokens : receives
  users ||--o{ invitations : accepts
  users ||--o{ enrollments : enrolled_in
  batches ||--o{ enrollments : has
  batches ||--o{ batch_courses : links
  courses ||--o{ batch_courses : included_in
  courses ||--o{ modules : has
  modules ||--o{ lessons : has
  lessons ||--o| media_assets : local_file
  lessons ||--o| lecture_references : external_ref
  users ||--o{ completions : finishes
  users ||--o{ watch_credit : tracks
  users ||--o{ lesson_playback : resumes
  users ||--o{ notes : writes
  courses ||--o{ assessments : contains
  assessments ||--o{ questions : has
  assessments ||--o{ attempts : graded_in
  users ||--o{ attempts : takes
  courses ||--o{ assignments : contains
  assignments ||--o{ submissions : receives
  batches ||--o{ training_sessions : schedules
  training_sessions ||--o{ attendance : records
  batches ||--o{ announcements : broadcasts
  users ||--o{ learning_plans : assigned
  lessons ||--o{ lesson_threads : Q_and_A
  lesson_threads ||--o{ lesson_replies : replies
  conversations ||--o{ messages : contains
  users ||--o{ focus_sessions : logs
  users ||--o{ study_certificates : earns
  users ||--o{ certificates : earns
```

---

## 3. Training Analytics Audit (Section 8)

All core analytics metrics are **computed from real SQLite records on the backend** (zero hardcoded or mocked dashboard numbers; only `TrainingPreview.jsx` on the public landing page displays an illustrative 60%/90% sample card).

| Metric | Source File & Line | Exact Formula / SQL / Logic | Verification |
|---|---|---|---|
| **Assessment Score (%)** | `server/api.mjs:520` | `Math.round((correct / qs.length) * 10000) / 100` where `correct` counts `answers[i] === q.correct_index` | Verified in `tests/assessment.test.mjs` & `tests/api.test.mjs` |
| **Error Count** | `server/api.mjs:521` | `errors = qs.length - correct` | Verified in `tests/assessment.test.mjs` |
| **Attempt Elapsed Time (s)** | `server/api.mjs:521` | `seconds = Math.max(1, Math.round((now - attempt.started_at) / 1000))` | Verified in `tests/assessment.test.mjs` |
| **Course Completion (%)** | `server/analytics.mjs:4-15`, `server/service.mjs:129` | Weighted by lesson count: `completedLessons / totalLessons` across assigned published courses | Verified in `tests/analytics.test.mjs` |
| **Trainee Average Score** | `server/service.mjs:130` | `Math.round(sum(submittedAttempts.score) / submittedAttempts.length)` | Verified in `tests/analytics.test.mjs` |
| **First-to-Latest Improvement** | `shared/quiz-results.mjs:2-36` | Groups completed attempts by `(userId, assessmentId)` sorted by `submittedAt`; compares `first.score` vs `latest.score`; `unresolvedAssessments` counts `latest.score < latest.passScore` | Verified in `tests/analytics.test.mjs` |
| **Batch Average & Trend** | `server/service.mjs:133-135` | `batch.average = Math.round(sum(batchAttempts.score) / count)`; `trend` = daily UTC (`YYYY-MM-DD`) average of `submittedAt` scores | Verified in `tests/analytics.test.mjs` |
| **Attendance Rate (%)** | `server/training-data.mjs:15-17` | `attended = count(status IN ('present','late'))`; `eligible = count(status != 'excused')`; `Math.round(attended / eligible * 100)` | Verified in `tests/training.test.mjs` |
| **Video Watch Time / Frontier** | `server/media.mjs:10-24`, `server/learning-tools.mjs:9-27` | `watch_credit.frontier` (max continuous watched seconds); `video_coverage` merges `[start, end]` intervals | Verified in `tests/media.test.mjs` & `tests/retention.test.mjs` |
| **Weekly Lesson Goal** | `server/learner-data.mjs:4-8` | `COUNT(*)` in `completions` within current UTC Monday–Monday week vs `learner_preferences.weekly_lesson_goal` (default 5) | Verified in `tests/personal-learning.test.mjs` |
| **Daily Streaks** | `server/study.mjs:24-29`, `server/learning-tools.mjs:78-82` | **Inconsistency:** `study.mjs` counts consecutive UTC days of `completions ∪ attempts`; `learning-tools.mjs` counts consecutive IST (`+330m`) days of `completions ∪ spatial_runs` | Verified separately in `tests/api.test.mjs` & `tests/retention.test.mjs` |
| **Leaderboard Rankings** | `server/study.mjs:42`, `server/learning-tools.mjs:72-76` | `study.mjs`: active batch trainees ranked by `completions` count. `learning-tools.mjs`: ranked by unhinted mastered `spatial_runs` | Verified |
