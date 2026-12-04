# Mind Trace AI — Performance Baseline Report (Phase 1)

**Measurement Date**: 2026-12-04  
**Database**: Neon PostgreSQL 18 (`mind-trace-sg`, region `aws-ap-southeast-1` — Singapore, pooled connection)  
**Target Scale**: < 100 active users (MVP launch)  
**Measurement Method**: Direct in-process ASGI benchmark against live Neon Singapore PostgreSQL (1 cold run + 5 warm runs per endpoint) with SQLAlchemy `before_cursor_execute` SQL query counter, plus Next.js 14 production build (`pnpm run build`) bundle analysis.

---

## 1. Backend API Baseline (Live Neon Singapore PostgreSQL)

| Endpoint | Role | HTTP | Cold (ms) | Warm p50 (ms) | Warm p95 (ms) | SQL (cold) | SQL (warm) |
|---|---|---:|---:|---:|---:|---:|---:|
| `GET /health` | Public | 200 | 141.7 | 2.8 | 3.4 | 0 | 0.0 |
| `GET /api/v1/professionals` | Public | 200 | 621.2 | 5.3 | 16.2 | 4 | 0.0 |
| `GET /api/v1/auth/me` | USER | 200 | 301.9 | 289.6 | 296.1 | 2 | 2.0 |
| `GET /api/v1/dashboard/overview` | USER | 200 | 594.6 | 533.9 | 770.8 | 6 | 6.0 |
| `GET /api/v1/notifications` | USER | 200 | 973.3 | 341.4 | 538.9 | 4 | 2.0 |
| `GET /api/v1/consultation-chat/rooms` | USER | 200 | **3,428.7** | **2,784.1** | **3,920.4** | **34** | **28.0** |
| `GET /api/v1/consultation-chat/rooms` | PRO | 200 | 500.8 | 263.8 | 685.1 | 4 | 2.0 |
| `GET /api/v1/professional/dashboard/stats` | PRO | 200 | 515.0 | 244.8 | 270.2 | 4 | 2.0 |
| `GET /api/v1/community/posts` | USER | 200 | 789.8 | 337.2 | 427.4 | 4 | 2.0 |
| `GET /api/v1/journals` | USER | 200 | 456.0 | 405.8 | 449.3 | 3 | 3.0 |
| `GET /api/v1/questionnaires/user/results` | USER | 200 | 663.7 | 380.5 | 427.4 | 4 | 2.0 |
| `GET /api/v1/wellness/plan` | USER | 200 | **1,503.2** | **1,359.3** | **1,448.6** | **17** | **14.0** |
| `GET /api/v1/admin/professionals` | ADMIN | 200 | 572.9 | 279.6 | 317.6 | 4 | 2.0 |

### Slowest Endpoints Identified
1. **`GET /api/v1/consultation-chat/rooms` (USER)**: `3,428.7 ms` cold / `2,784.1 ms` warm p50 / **`34` cold & `28` warm SQL queries**.
2. **`GET /api/v1/wellness/plan`**: `1,503.2 ms` cold / `1,359.3 ms` warm p50 / **`17` cold & `14` warm SQL queries**.
3. **`GET /api/v1/notifications`**: `973.3 ms` cold / `341.4 ms` warm p50.
4. **`GET /api/v1/dashboard/overview`**: `594.6 ms` cold / `533.9 ms` warm p50 / `770.8 ms` warm p95 (`6` SQL queries).
5. **`GET /api/v1/auth/me`** (runs on every auth check): `289.6 ms` warm p50 (`2` SQL queries per call).

---

## 2. Frontend Production Bundle Baseline (`next build`)

- **Shared First Load JS**: `87.6 kB`
- **Heaviest Routes**:
  - `/dashboard`: **`121 kB` route JS / `231 kB` First Load JS** (eagerly bundles `recharts` + D3 via `EmotionalTrendCharts`).
  - `/screening`: `19.5 kB` / `123 kB` First Load JS.
  - `/numerology`: `16.5 kB` / `123 kB` First Load JS.
  - `/`: `10.9 kB` / `126 kB` First Load JS.
  - `/wellness-plan`: `10.2 kB` / `114 kB` First Load JS.
  - `/community`: `10.7 kB` / `105 kB` First Load JS.

---

## 3. Confirmed Root Causes

1. **Write-on-Read & N+1 Storm in `consultation_chat.py` (`GET /rooms`)**:
   - `list_chat_rooms` calls `ensure_conversation_for_appointment` (which executes `find_one_and_update` -> `UPDATE` + `SELECT` on Neon!) for every appointment pair inside a `GET` handler, plus per-room `find_one` on `professionals`, `users`, `consultation_messages`, and `count_documents`.
   - Combined with 4-second overlapping frontend `setInterval` polling (with no in-flight lock or visibility check), this directly causes **28–34 SQL queries per poll** and `Pending` room/message pileups.
2. **N+1 Lazy Load in Authentication (`PGUserRepository.get_by_id`)**:
   - `get_current_user` executes `SELECT * FROM users WHERE id = ?`, then `_pg_user_to_current_user` accesses `pg_user.profile`, triggering a second network round-trip (`SELECT * FROM user_profiles WHERE user_id = ?`) on **every authenticated API request** (~120–150 ms wasted per request).
3. **Privacy & Scalability Risk in `pg_store.py` Collection Cache**:
   - `PGCollectionAdapter` previously applied a 5-second shared in-memory snapshot cache across all collections (including sensitive user collections) and loaded full tables via `SELECT *` instead of pushing simple equality filters (`user_id`, `id`, `conversation_id`) down to PostgreSQL `WHERE` clauses.
4. **Blocking Sync Gemini Call in `ai_service.py` (`analyze_emotion`)**:
   - `analyze_emotion` calls synchronous `client.models.generate_content(...)` without `asyncio.to_thread` or `asyncio.wait_for`, blocking the FastAPI event loop for 3–10 seconds per emotion analysis request.
5. **Frontend Auth Hydration & Redundant Calls**:
   - `AuthContext` starts with `user = null, isLoading = true` even when a valid cached user exists in `localStorage`, blocking initial shell paint until `/api/v1/auth/me` completes.
   - `Navbar` re-fetches `/api/v1/notifications` on every `[user]` object reference change instead of `[user?.id]`.
   - `ConsultationChatView` and `messages/page.tsx` poll every 4 seconds without in-flight guards or `document.visibilityState` checks.
6. **Eager Chart Bundling on `/dashboard`**:
   - `EmotionalTrendCharts` (Recharts) is imported synchronously, inflating `/dashboard` First Load JS to `231 kB`.
7. **Unfinished Payment Simulation Exposed in Production UI**:
   - `POST /api/v1/vip/orders` and `POST /api/v1/vip/simulate-payment` allow users to self-grant VIP without real bank payment.

---

## 4. Unconfirmed Hypotheses (To Monitor in Staging)
- **Neon Free Tier Compute Auto-Suspend**: After 5 minutes of inactivity, Neon's serverless compute suspends and adds ~1.5–3s cold-start latency on the very first request. This is a platform characteristic of Neon Free tier, not a code bug; upgrade to a paid tier or keep-warm ping only if required post-launch.
- **Cloudinary Image Transform Latency**: Under real traffic with large user-uploaded community photos, unoptimized Cloudinary URLs could increase LCP; using `f_auto,q_auto` transforms is recommended in staging validation.
