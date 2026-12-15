# TAP — Prioritized Recommendations

All recommendations below are prioritized for **functional correctness, reliability, data persistence, and zero-cost hosting**.

---

## Priority 1 — Before Sharing or Client Demonstration (Minimum Fixes)

1. **Decide & Configure Database Persistence (`BUG-01`)**
   - **Problem:** Render Free Tier wipes `./data/learnspace.db` on sleep/redeploy.
   - **Zero-Cost Solution:** Migrate `server/db.mjs` queries to **Neon PostgreSQL** or **Supabase Postgres** (both have free tiers that persist indefinitely across Render free-tier restarts and redeploys), **or** use **Turso (libSQL)** which requires minimal SQL dialect changes from SQLite.
   - **Interim Demo Workaround:** If keeping SQLite for a one-off walkthrough, warn reviewers that Render resets to seeded demo data on restart.

2. **Fix `demoMode` Visibility on Production Demo Deployments (`BUG-02`)**
   - **Problem:** `NODE_ENV=production` disables `demoMode` (`server/index.mjs:71`), hiding the `/login` quick-fill buttons and skipping the 3 CS tracks even when `--demo` is passed in `render.yaml:7`.
   - **Fix:** Support an explicit `DEMO_MODE=true` environment variable in `server/index.mjs:71` for staging/demo hosts (and leave it `false` for real client production).

3. **Configure Transactional Email Provider on Render (`BUG-06`)**
   - **Problem:** `emailProvider` defaults to `outbox` on Render, so registration verification, forgot-password, and invite emails are not sent.
   - **Zero-Cost Solution:** Add a free-tier **Resend** (`RESEND_API_KEY`) or **Gmail SMTP** (`EMAIL_PROVIDER=smtp`, `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`) in the Render Environment dashboard.

4. **Quick Code Safety Fixes (`BUG-05`, `BUG-08`)**
   - Guard `new URL(session.location_url)` in `server/calendar.mjs:10` against relative paths so `.ics` downloads never return `500`.
   - Guard `courses.find(c => c.id === assignment.course_id)` in `src/TraineePortal.jsx:76` before calling `open()`.

---

## Priority 2 — Core Feature & Content Completeness

5. **Sync Missing Modules 19–20 to Cloudflare R2 (`BUG-03`)**
   - Upload the remaining 26 lessons from `C:\Docker Course` (`docs/local-course-catalog.json`) to Cloudflare R2 and regenerate `server/r2-catalog.json` so all 147 DevOps lessons are available when your laptop is off.

6. **Enable AI Tutor Captions for R2 Courses (`BUG-04`)**
   - Update `server/lesson-tutor.mjs` and `server/lesson-answer.mjs` to fetch and cache `lessons.subtitle_url` (WebVTT) when `media_assets.subtitle_path` is absent, restoring transcript-grounded AI answers in production.

7. **Complete Course & Assessment Authoring in `StaffPortal.jsx` (`BUG-07`)**
   - Add UI + API endpoints to append/remove modules/lessons on existing courses and edit/delete existing assessments and questions.

8. **Unify Streaks, Certificates & Leaderboards (`BUG-10`)**
   - Consolidate `server/study.mjs` and `server/learning-tools.mjs` into one canonical streak timezone (UTC), one certificate table, and one leaderboard rule.

---

## Priority 3 — Security, UX Polish & Repo Hygiene

9. **Protect R2 Videos with Presigned URLs (`BUG-11`)**
   - Replace static `pub-*.r2.dev` public URLs with short-lived S3 presigned URLs issued by `/api/media/:id` after `courseAccess()` checks.
10. **Fix Pin Authorization (`BUG-09`):** Validate `integer(body.id)` and restrict unpinning in `server/messaging.mjs:47-52`.
11. **UI/UX & Code Cleanup (`BUG-12`):** Add a back-to-home link on `/?certificate=`, add a loading state in `StudyStudio.jsx`, change `body { min-width: 360px }` to `320px` in `src/theme.css:2`, split `LessonDiscussion` chunk if desired, and remove unused `server/grading.mjs`, `src/LearningJourney.jsx`, `LandingLab`, `PublicSections`, `TrendChart`, and unused imports.
12. **Document Video Redistribution Rights:** Confirm licensing/internal-use clearance for the 147 DevOps course videos before broader client rollout.
