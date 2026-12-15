# TAP — Functional & End-to-End Test Results

## 1. Automated Test Suite Execution Summary

All automated checks were executed locally against **isolated databases** (`:memory:` or `os.tmpdir()` temporary SQLite files deleted on cleanup) on **2026-12-14** (commit `776a07eb5e703c59eb4459ec3861b896da86a047`, Node.js `v24.21.0`).

| Suite | Command | Result | Duration | Notes |
|---|---|---|---|---|
| **Unit, API, Security, AI & Media Suite** | `npm test` (`node --test tests/*.test.mjs`) | **79 / 79 Passed** (0 Failed, 0 Skipped) | `8.79s` | Covers 23 test files (`analytics`, `api`, `appearance`, `assessment`, `assistant`, `auth-email`, `cs-tracks`, `debrief`, `development-server`, `lesson-tutor`, `media`, `personal-learning`, `practical-lab`, `profile-discussions`, `rate-limit`, `realtime`, `retention`, `sites-worker`, `spatial-coach`, `static-csp`, `telemetry`, `training`, `ui-contract`, `workflow`). |
| **Playwright Headless E2E Suite** | `npm run test:e2e` (`playwright test`) | **5 / 5 Passed** (0 Failed, 0 Skipped) | `28.8s` | Uses isolated `tests-e2e/e2e-server.mjs` (`tmpdir()` SQLite DB). |
| **Production Build** | `npm run build` | **Passed** | `16.07s` | Builds `dist/client` + `dist/server/index.js` + `dist/.openai/hosting.json`. |
| **Live Non-Destructive Checks** | `Invoke-WebRequest` on `tap-training-portal.onrender.com` & `r2.dev` | **Passed (Read-only)** | — | `/api/health` (`200`), `/` (`200` + CSP), `/api/discovery` (`200`, 7 courses, 1 batch), `/api/public-config` (`200`), R2 MP4 `HEAD` (`200`, `Accept-Ranges: bytes`). |

---

## 2. End-to-End Workflow Matrix (FLOW 1 – FLOW 12)

Only workflows directly observed in executed tests or isolated runs are marked **PASS**.

| Flow ID | Scenario | Expected Result | Actual Result & Evidence | Status |
|---|---|---|---|---|
| **FLOW 1** | Trainee registration → verification → login → dashboard → logout | Account created, email verified once, login sets session cookie, dashboard renders, logout revokes session | Registration + verification banner + settings verified in `tests-e2e/app.spec.mjs:46-85` (`PASS`); token verification + login + logout verified in `tests/auth-email.test.mjs` & `tests/api.test.mjs` (`PASS`). | **PASS** |
| **FLOW 2** | Admin creates trainer → creates batch → assigns course → enrolls trainee | Admin provisions trainer, batch, course assignment, and enrollment; trainee gains access | Verified in `tests/api.test.mjs` (`admin creates users and batches, assigns courses and enrollment grants access`, `546.6ms`) and invite flow in `tests-e2e/app.spec.mjs:134-172` (`PASS`). | **PASS** |
| **FLOW 3** | Trainer creates course → adds lesson → creates assessment → publishes course | Trainer authors course/lesson/assessment and publishes; trainee sees published course | Verified in `tests/workflow.test.mjs` (`published course -> trainee assessment/submission -> trainer grading -> admin report`, `482.1ms`). | **PASS** |
| **FLOW 4** | Trainee opens lesson → watches video → switches tab → resumes video → completes lesson | Video plays, tab switch pauses, resume position persists, sequential completion requires `watch_credit` | Server Range streaming, `playback` resume, `watch_credit` speed cap, and sequential completion verified in `tests/media.test.mjs` & `tests/api.test.mjs` (`PASS`). Browser `<video>` tab-switch auto-pause in `src/useLessonWatch.js:31-35` verified by code inspection (**not executed in Playwright headless browser**). | **PARTIAL (API PASS / Browser Video NOT TESTED)** |
| **FLOW 5** | Trainee attempts assessment → submits answers → score, errors & time recorded → analytics update | Server computes `score`, `errors`, `seconds`; analytics match DB | Verified in `tests/assessment.test.mjs`, `tests/analytics.test.mjs`, and `tests/workflow.test.mjs` (`PASS`). | **PASS** |
| **FLOW 6** | Trainer reviews trainee performance → provides feedback → trainee receives feedback | Trainer views learner progress, grades submission / resolves learning plan; trainee receives it | Verified in `tests/api.test.mjs`, `tests/training.test.mjs`, and `tests/workflow.test.mjs` (`PASS`). | **PASS** |
| **FLOW 7** | Admin views batch analytics → filters results → exports report | Batch metrics & filtered CSV export match scoped records | Verified in `tests/analytics.test.mjs` & `tests/training.test.mjs` (`filtered reports use inclusive UTC days...`, `334.7ms`, `PASS`). | **PASS** |
| **FLOW 8** | Trainee completes required activities → certificate generated → downloaded & verified | Certificate issued when lessons + assessments/coverage met; `/api/verify/:code` returns record | Certificate issuance & `/api/verify/:code` verified in `tests/retention.test.mjs` (`257.3ms`, `PASS`). Client HTML download (`src/certificate.js`) verified by code inspection. | **PASS (API) / PARTIAL (Download UI)** |
| **FLOW 9** | Trainer and trainee exchange messages | Direct & batch messages deliver with cursor pagination, unread counts, and SSE sync | Verified in `tests/api.test.mjs` (4 messaging tests, `PASS`) and SSE Q&A sync in `tests-e2e/app.spec.mjs:87-132` (`PASS`). | **PASS** |
| **FLOW 10** | Trainee asks a course-related question to AI assistant | In-lesson Study Tutor & Ask TAP return lesson-grounded answer, quiz, and diagram | Verified in `tests-e2e/app.spec.mjs:174-206` (`PASS`), `tests/lesson-tutor.test.mjs` (`PASS`), `tests/assistant.test.mjs` (`PASS`). Live Gemini API key calls on Render were **not** executed (`test` uses fallback/mocked Gemini). | **PASS (Local/Fallback) / NOT VERIFIED (Live Render Gemini)** |
| **FLOW 11** | User refreshes browser → session and progress remain available | `GET /api/auth/me` restores session and persisted workspace state | Verified in `tests/api.test.mjs` (`real HTTP login, cookie, CSRF, workspace, file routes and logout`, `PASS`). Note: active sub-tab resets to home on reload (`routes.js`). | **PASS** |
| **FLOW 12** | Local server restarts → existing users and progress remain available | Reopening SQLite file retains session, user, and notes | Verified via isolated `tmpdir()` server restart test (`FLOW_12_RESTART_PERSISTENCE=PASS`) and `tests/api.test.mjs` (`SQLite records survive database reopen`, `174.0ms`) + `tests/rate-limit.test.mjs`. **(Production Render persistence is NOT guaranteed due to ephemeral disk.)** | **PASS (Local SQLite)** |
