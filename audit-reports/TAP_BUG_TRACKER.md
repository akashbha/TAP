# TAP — UI/UX Audit & Consolidated Bug Tracker

---

## 1. UI/UX Audit (Section 14)

### 1.1 Public Website & Theme System
- **Visual Consistency & Typography:** Strong warm ivory (`#FFFCF6` / `#FAF7F0`) and charcoal editorial aesthetic with self-hosted `Cardo`, `Inter`, and `Space Grotesk` `.woff2` fonts (`public/assets/fonts/`). Zero CSP violations or missing asset 404s confirmed in Playwright E2E (`tests-e2e/app.spec.mjs:7-44`).
- **Dark & Light Mode:** Single-click iOS-style toggle (`src/AppearanceControl.jsx`) switches `light` ↔ `dark`, persists to `localStorage`, and sets `<meta name="theme-color">` pre-paint (`public/theme-init.js`).
- **Ask TAP Launcher:** Floating bottom-right button (`src/Discovery.jsx`) styled cleanly without obscuring primary hero actions.
- **Minor Issues:**
  - `src/PublicTools.jsx:14-18`: `/?certificate=<code>` view renders without a "Back to home" link or theme toggle.
  - `src/theme.css:2`: `body { min-width: 360px }` overrides `styles.css:10` (`320px`), risking slight horizontal scroll on very narrow 320px phones.

### 1.2 Portals, Navigation, States & Accessibility
- **Navigation:** `WorkspaceHeader.jsx` keeps 5 primary tabs in `TraineePortal` with a `Tools` dropdown and bottom `.academy-mobile-dock` on mobile; `StaffPortal` uses a responsive `.staff-mobile-menu` drawer. Reloading `/app` resets to the default tab because `routes.js` does not encode sub-views in URLs.
- **Charts & Dashboards:** `AnalyticsChart.jsx` renders Recharts `LineChart` paired with an accessible `<details>` HTML `<table>` fallback.
- **Forms & Accessibility:** All JSX form controls have explicit `id` and `name` attributes (enforced by `tests/static-csp.test.mjs`). Skip links, `aria-live`, `role="dialog"`, and `prefers-reduced-motion` are implemented.
- **Empty / Loading / Error States:** Covered across portals with retry buttons, except `StudyStudio.jsx:15-39` which renders only the heading while `/api/study` initially loads.
- **Bundle Size Warning:** `vite build` reports `LessonDiscussion-Bs2-agS5.js` at `537.65 kB` (>500 kB chunk warning).

---

## 2. Consolidated Bug & Incomplete Feature Tracker (Section 15)

| ID | Description | Affected Module | Severity | Evidence & Root Cause | File & Line | Recommended Solution | Effort | Fix Before Demo? |
|---|---|---|---|---|---|---|---|---|
| **BUG-01** | **Production SQLite DB is ephemeral on Render Free Tier** | Database / Deployment | **P0 – Critical** | `render.yaml:5` uses `plan: free` with no persistent disk; `db.mjs:6` stores SQLite in `./data/learnspace.db` inside the container, wiping all runtime users/progress on sleep or redeploy. | `render.yaml:5-7`, `server/db.mjs:6` | Migrate DB layer to free hosted Postgres (Neon/Supabase) or Turso (libSQL), or upgrade to Render Persistent Disk. | High | **Yes (if persistence is expected)** |
| **BUG-02** | **`demoMode` forced `false` in production, hiding `/login` demo quick-fill & skipping CS tracks** | Auth / Seeding | **P1 – High** | `index.mjs:71` checks `NODE_ENV !== 'production'`; Render sets `NODE_ENV=production`, so `/api/public-config` returns `demoMode: false` live even though `render.yaml:7` passes `--demo`. | `server/index.mjs:71-72`, `render.yaml:7` | Add explicit `DEMO_MODE=true` env flag check if demo logins/CS tracks are desired on staging/demo deployments. | Low | **Yes (for demo)** |
| **BUG-03** | **26 DevOps lessons (Modules 19–20) missing from `r2-catalog.json`** | Video Courses / R2 | **P1 – High** | `docs/local-course-catalog.json` has 20 modules / 147 lessons, while `server/r2-catalog.json` has 18 modules / 121 lessons. | `server/r2-catalog.json`, `docs/local-course-catalog.json` | Upload remaining modules 19–20 to R2 and regenerate/update `server/r2-catalog.json`. | Low–Med | **Optional** |
| **BUG-04** | **AI Study Tutor & Ask TAP lack video captions on R2 courses** | AI / Subtitles | **P1 – High** | `import-courses.mjs:84` deletes `media_assets` when using R2; `lesson-tutor.mjs:248` & `lesson-answer.mjs:40` only read `media_assets.subtitle_path`. | `server/import-courses.mjs:84`, `server/lesson-tutor.mjs:248-255` | Fetch/cache `lessons.subtitle_url` `.vtt` text (with timeout) when `subtitle_path` is absent. | Medium | **No** |
| **BUG-05** | **`.ics` calendar export throws `500` if session `location_url` is relative** | Training Calendar | **P1 – High** | `calendar.mjs:10` calls `new URL(session.location_url)` without a base URL, while `training-api.mjs:21` allows relative `/api/media/...` URLs. | `server/calendar.mjs:10`, `server/training-api.mjs:21` | Pass `appOrigin` base or validate `new URL(url, 'https://example.invalid')` / restrict `locationUrl` to `https://`. | Low | **Yes** |
| **BUG-06** | **Transactional email unconfigured on Render (`outbox` only)** | Auth / Email | **P1 – High** | Live `/api/public-config` returns `emailConfigured: false, emailProvider: "outbox"`. Verification/reset/invite emails are not delivered externally. | `render.yaml`, `server/mailer.mjs:16-28` | Configure `RESEND_API_KEY` or `SMTP_*` env vars in Render dashboard. | Low | **Yes (if testing email)** |
| **BUG-07** | **Course/Assessment post-creation authoring gaps in Staff UI** | Trainer / Admin Portal | **P2 – Medium** | `StaffPortal.jsx:100` edits existing lessons/course info only—no UI to add/delete modules or lessons, or edit/delete assessments/assignments. | `src/StaffPortal.jsx:66-67, 100` | Add `POST /api/courses/:id/modules`, lesson add/delete, and assessment edit/delete endpoints + UI. | Medium | **No** |
| **BUG-08** | **Potential null-dereference in Trainee assignment view** | Trainee Portal | **P2 – Medium** | `courses.find(c => c.id === assignment.course_id)` is passed to `open(...)` without checking if undefined. | `src/TraineePortal.jsx:76` | Add optional chaining / fallback guard before calling `open()`. | Low | **Yes (quick safety)** |
| **BUG-09** | **Any conversation member can unpin any message & unvalidated `id`** | Messaging | **P2 – Medium** | `DELETE FROM message_pins WHERE message_id=?` ignores `pinned_by`/staff role and skips `integer(body.id)`. | `server/messaging.mjs:47-52` | Validate `integer(body.id)` and restrict unpinning to pinner or staff. | Low | **No** |
| **BUG-10** | **Duplicate certificate & inconsistent streak/leaderboard implementations** | Study Tools / Learning Tools | **P2 – Medium** | `study.mjs` (UTC completions+attempts, `study_certificates`) vs `learning-tools.mjs` (IST completions+spatial, `certificates` + `video_coverage`). | `server/study.mjs:24-43, 98`, `server/learning-tools.mjs:28-33, 72-82` | Consolidate into a single canonical streak, certificate, and leaderboard service. | Medium | **No** |
| **BUG-11** | **R2 videos use unauthenticated Public Development URL** | Video Security | **P2 – Medium** | `pub-*.r2.dev` URLs are directly accessible without a TAP session if extracted from network traffic. | `render.yaml:19`, `server/r2-catalog.json` | Generate short-lived R2 S3 presigned URLs per authenticated `/api/media` request. | Medium | **No** |
| **BUG-12** | **Dead code, unused imports, and minor UI polish** | Frontend / Backend | **P3 – Low** | Unused `server/grading.mjs`, `src/LearningJourney.jsx`, `LandingLab`/`PublicSections` (`PublicTools.jsx`), `TrendChart` (`StaffPortal.jsx:78`), `Play` (`LandingPage.jsx:7`), `recharts` (`TraineePortal.jsx:5`), `StudyStudio` missing loading state, `min-width: 360px` (`theme.css:2`), `Certificate` back link (`PublicTools.jsx:14`). | Multiple (see column) | Clean up dead exports/imports, add loading state and back link, set `min-width: 320px`. | Low | **No** |
