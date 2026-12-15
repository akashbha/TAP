# TAP — AI, Security & Deployment Audit

---

## 1. AI & Chatbot Audit (Section 9)

### 1.1 Providers, Exact Model Names & Configuration
| Feature | Source File | Primary Model | Fallback Models / Providers |
|---|---|---|---|
| **In-Lesson Study Tutor** (`explain`, `quiz`, `diagram`) | `server/lesson-tutor.mjs:124-317` | Gemini `GEMINI_MODEL \|\| 'gemini-2.5-flash'` (`render.yaml:29`) | Gemini fallbacks (`GEMINI_FALLBACK_MODEL`, `gemini-3.5-flash-lite`, `gemini-2.5-flash-lite`) → **Groq** (`llama-3.1-8b-instant`) → **Ollama** (`llama3.2`) → **Rule-based fallback** |
| **Image Diagram Generation** | `server/lesson-tutor.mjs:186-208, 629-631` | Gemini `GEMINI_IMAGE_MODEL \|\| 'gemini-2.5-flash-image'` | Only runs if `ENABLE_GEMINI_IMAGE === 'true'`; otherwise returns structured SVG/JSON diagram (`layers` + `connections`) or `buildFallbackDiagram` |
| **Ask TAP Chatbot** (Guest & Trainee) | `server/lesson-answer.mjs:1-146` | Uses `runAiCompletion` (same Gemini → Groq → Ollama cascade) | Deterministic keyword/regex matching over courses, batches, and local captions |
| **Practical Spatial Debrief** | `server/debrief.mjs:17-36` | Gemini `GEMINI_MODEL \|\| 'gemini-3.5-flash-lite'` | **No text LLM fallback** (returns `{available: false, evidence}` if unconfigured, or `503` on error) |
| **Lab Readiness Predictor** | `server/practice-model.mjs:1-30` | Local logistic regression (`server/practice-model.json`) | Deterministic 5-feature math (no external API) |

### 1.2 Failover, Quota, Transcripts & Context Handling
- **Multi-Key Failover (`lesson-tutor.mjs:149-184`):** Collects `[GEMINI_API_KEY, GEMINI_API_KEY_2, GEMINI_API_KEY_FALLBACK, ...GEMINI_API_KEYS]`, tries primary model then fallback models per key on `404/429/500/502/503` (25s timeout) before advancing to the next key, then cascades to Groq/Ollama.
- **Conversation History:** Stateless per request (no multi-turn DB/session chat memory).
- **AI-Generated Video:** **Not implemented.**
- **Video Transcript Integration Gap:** `lesson-tutor.mjs:248-255` and `lesson-answer.mjs:40` read transcripts from `media_assets.subtitle_path` on local disk. Because R2-linked courses delete `media_assets` rows (`import-courses.mjs:84`) and store only `lessons.subtitle_url`, **AI Study Tutor and Ask TAP do not receive video caption transcripts for R2-hosted DevOps courses in production**.
- **Real AI vs Rule-Based:** Clearly separated—`lesson-tutor.mjs` returns `provider` (`'gemini'`, `'groq'`, `'ollama'`, or `'fallback'`) and `model` (`'lesson-guide'` on fallback).

---

## 2. Defensive Security & Privacy Review (Section 11)

| Control | Implementation & Evidence | Assessment |
|---|---|---|
| **Password Hashing** | `node:crypto` `scrypt` (`N:16384, r:8, p:1`, 64-byte key, 16-byte random salt) + `timingSafeEqual` + `dummyHash` for non-existent users (`security.mjs:6-17`, `api.mjs:29, 119`). | **Strong** |
| **Session & Cookies** | 32-byte random token stored as SHA-256 `digest()` in `sessions`; `HttpOnly; SameSite=Strict; Path=/; Max-Age=86400`; `Secure` enabled when `COOKIE_SECURE=true` or `NODE_ENV=production` (`api.mjs:25, 33`, `index.mjs:83`). | **Strong** |
| **CSRF & Origin Checks** | Unsafe methods verify `Content-Type: application/json`, `Origin` vs `appOrigin`/`Host`, `Sec-Fetch-Site !== 'cross-site'`, and `X-CSRF-Token === session.csrf` (`api.mjs:104-111, 295`). | **Strong** |
| **Authorization** | Server-side `role()`, `batchAccess()`, `courseAccess()`, `learnerAccess()` on every route (`service.mjs:47-82`); trainees cannot DM admins (`messaging.mjs`). | **Strong** |
| **SQL Parameterization** | All queries use prepared `?` placeholders (`node:sqlite`); dynamic column names in `db.mjs` are hardcoded arrays. | **Strong** |
| **Rate Limiting** | Persisted in SQLite `rate_limits` table across restarts (`api.mjs:35-52`): login (10/15m), register (10/15m), forgot/verify/password-change, public AI (30/15m), tutor (45/15m). | **Strong** |
| **CSP & Security Headers** | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: same-origin`, `Permissions-Policy`, strict CSP with self-hosted fonts (`index.mjs:43-45`). | **Strong** |
| **User Content & Uploads** | React escapes JSX; `security.mjs:74-88` validates avatar PNG/JPEG/GIF/WEBP magic bytes (<=256 KB); `api.mjs:527-532` limits assignment files to <=10 MB & safe extensions; `csv()` prevents formula injection (`security.mjs:89`). | **Strong** |
| **Telemetry & Secrets** | `telemetry.mjs:3-15` redacts sensitive keys from logs; `.env` is gitignored; no secrets in `render.yaml` (`sync: false`). | **Strong** |
| **Gaps / Risks** | 1. `R2_PUBLIC_URL` (`pub-*.r2.dev`) is unauthenticated—anyone with a direct `.mp4` URL can stream outside the app.<br>2. Demo accounts (`seed.mjs --demo`) are seeded in Render (`render.yaml:7`) with standard demo credentials—unsafe if real employee PII is ever added without removing `--demo`.<br>3. `PUT /api/messaging/pin` lets any member unpin any message (`messaging.mjs:49`). | **Actionable** |

---

## 3. Deployment Audit (Section 12)

**Live URL:** `https://tap-training-portal.onrender.com/`  
**Non-Destructive Live Checks Performed (2026-12-14):**
- `GET /api/health` → `200 OK` (`uptimeSeconds: 3`, `database: "connected"`, `statusBuckets: {"2xx": 2}`, `memoryMb: {rss: 72, heapUsed: 11}`, `errorTracking: {sentry: false, webhook: false}`). Observed ~18s response time due to Render Free Tier cold start.
- `GET /` → `200 OK` with full CSP header.
- `GET /api/discovery` → `200 OK` (`7` courses, `1` batch).
- `GET /api/public-config` → `200 OK` (`{"demoMode":false,"emailConfigured":false,"emailProvider":"outbox","requireVerifiedEmail":false}`).
- `HEAD` on R2 MP4 (`pub-0ba9841285ff4a6e9e663febfd599df6.r2.dev/.../1.%20Docker%20Editions%20Which%20Do%20I%20Use.mp4`) → `200 OK`, `Content-Length: 38691261`, `Accept-Ranges: bytes`.

### 3.1 Configuration & Environment Comparison
- **Hosting Provider & Plan:** Render Web Service (`tap-training-portal`), `runtime: node`, `plan: free` (`render.yaml:1-5`).
- **Build & Start (`render.yaml:6-7`):** `buildCommand: npm ci && npm run build`, `startCommand: node server/seed.mjs --demo && node server/index.mjs --demo`, Node `24`.
- **Env Var Names in `render.yaml` (no values exposed):** `NODE_VERSION`, `COOKIE_SECURE`, `APP_ORIGIN`, `HOST`, `R2_PUBLIC_URL`, `LOCAL_COURSE_OWNER`, `LOCAL_COURSE_BATCHES`, `GEMINI_API_KEY`, `GEMINI_API_KEY_2`, `GEMINI_MODEL`. (Render also sets `NODE_ENV=production` and `PORT` automatically.)
- **Production vs Development Differences:**
  1. `NODE_ENV=production` disables `demoMode` in `server/index.mjs:71` (`demoMode: false` confirmed by live `/api/public-config`), hiding `/login` quick-fill buttons and skipping the 3 CS tracks (`importTracks`).
  2. `emailProvider` is `"outbox"` on Render (no SMTP/Resend/SES keys in `render.yaml`).
  3. `errorTracking` (`sentry`, `webhook`) is `false` on Render.

### 3.2 Local Dependency & "Laptop Switched Off" Check
| Dependency | Works When Developer Laptop Is Off? | Notes |
|---|---|---|
| **Frontend & Backend (`onrender.com`)** | **Yes** | Hosted on Render (`dist/client` + `server/index.mjs`). |
| **121 R2 DevOps Videos & Subtitles** | **Yes** | Hosted on Cloudflare R2 (`r2.dev`), verified `200 OK`. |
| **32 Fixture Lessons** | **Yes** | Hosted on `interactive-examples.mdn.mozilla.net`. |
| **26 Local-Only Videos (Modules 19–20)** | **No** | Present in `C:\Docker Course` (`docs/local-course-catalog.json`), omitted from `server/r2-catalog.json`. |
| **Ollama Local AI** | **No** | `127.0.0.1:11434` is local-only; Render relies on `GEMINI_API_KEY` / `GEMINI_API_KEY_2` or fallback. |
| **Production Database Persistence** | **No (Ephemeral)** | Render Free Tier has no persistent disk; SQLite resets on sleep/redeploy. |

### 3.3 Items Requiring Render Dashboard Access to Confirm
- Exact values/validity of `GEMINI_API_KEY` and `GEMINI_API_KEY_2` (`sync: false` in `render.yaml`), auto-deploy branch settings, Render runtime logs, and whether any manual env vars (e.g. `GROQ_API_KEY`, `RESEND_API_KEY`, `SENTRY_DSN`) were added in the Render UI outside `render.yaml`.
