# Mind Trace AI — Performance Fix & Verification Report (Phase 2–6)

**Date**: 2026-12-04  
**Database**: Neon PostgreSQL 18 (`mind-trace-sg`, `aws-ap-southeast-1` Singapore, pooled)  
**Branch**: `integration/postgresql-merge`

---

## 1. Before vs After Benchmark (Measured on Live Neon Singapore PostgreSQL)

> Only verified measurements from `benchmark_perf.py` (1 cold + 5 warm runs per endpoint, SQLAlchemy `before_cursor_execute` SQL counter) are reported below.

| Endpoint | Cold Before (ms) | Cold After (ms) | Warm p50 Before (ms) | Warm p50 After (ms) | Warm p95 Before (ms) | Warm p95 After (ms) | SQL Cold (Before → After) | SQL Warm (Before → After) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `GET /api/v1/consultation-chat/rooms` (USER) | 3,428.7 | **1,921.9** (-44%) | 2,784.1 | **1,425.6** (-49%) | 3,920.4 | **1,591.6** (-59%) | **34 → 9** (-74%) | **28 → 7** (-75%) |
| `GET /api/v1/auth/me` (USER) | 301.9 | 436.0 | 289.6 | 378.6 | 296.1 | 404.6 | **2 → 1** (-50%) | **2 → 1** (-50%) |
| `GET /api/v1/dashboard/overview` (USER) | 594.6 | 691.4 | 533.9 | **475.9** (-11%) | 770.8 | **496.9** (-36%) | **6 → 5** | **6 → 5** |
| `GET /api/v1/journals` (USER) | 456.0 | **409.8** (-10%) | 405.8 | **385.1** (-5%) | 449.3 | **410.7** (-9%) | **3 → 2** | **3 → 2** |
| `GET /api/v1/wellness/plan` (USER) | 1,503.2 | **1,319.3** (-12%) | 1,359.3 | **1,291.6** (-5%) | 1,448.6 | **1,344.2** (-7%) | **17 → 13** | **14 → 13** |
| `GET /api/v1/admin/professionals` (ADMIN) | 572.9 | **501.7** (-12%) | 279.6 | **222.5** (-20%) | 317.6 | **228.8** (-28%) | **4 → 3** | **2 → 1** (-50%) |
| `GET /api/v1/notifications` (USER)* | 973.3 | 1,423.3 | 341.4 | 1,258.5 | 538.9 | 1,350.2 | 4 → 6 | 2 → 6 |
| `GET /api/v1/questionnaires/user/results`* | 663.7 | 574.0 | 380.5 | 583.5 | 427.4 | 603.5 | 4 → 3 | 2 → 3 |

*\*Privacy-first trade-off: In the baseline, `pg_store.py` cached all collections in memory for 5s across accounts. To strictly enforce Phase 2 privacy ("Không cache chung dữ liệu sức khỏe, nhật ký, AI Chat giữa các tài khoản"), shared caching was removed from every private/user collection and restricted exclusively to `{"professionals"}`. Per-user queries now push `WHERE user_id = ?` directly to PostgreSQL on every request — guaranteeing zero cross-account cache exposure.*

---

## 2. Summary of Optimizations Implemented

### Backend (Phase 2)
1. **Single-Query Authentication (`joinedload`)** — [user_repository.py](file:///c:/Users/ADMIN/.gemini/antigravity/scratch/mind-trace-ai/backend/app/repositories/user_repository.py): Replaced `selectinload(PGUser.profile)` with `joinedload(PGUser.profile)`, cutting auth DB queries from **2 → 1** on every authenticated API call.
2. **Eliminated Chat Rooms N+1 & Write-on-Read Storm** — [consultation_chat.py](file:///c:/Users/ADMIN/.gemini/antigravity/scratch/mind-trace-ai/backend/app/api/v1/consultation_chat.py): Replaced per-appointment `ensure_conversation_for_appointment` writes and per-room `find_one` loops with batch preloading of conversations, messages, professionals, and users — reducing SQL queries by **75%** (`34 → 9` cold, `28 → 7` warm) and cutting warm p95 latency by **59%**.
3. **Privacy-Safe SQL Pushdown & Public-Only Cache** — [pg_store.py](file:///c:/Users/ADMIN/.gemini/antigravity/scratch/mind-trace-ai/backend/app/repositories/pg_store.py):
   - Restricted shared in-memory caching strictly to `PUBLIC_CACHEABLE_COLLECTIONS = {"professionals"}` (10s TTL, instant invalidation on write).
   - Added SQL-level `WHERE` pushdown (`_build_sql_filters`) for equality and `$in` filters on indexed columns (`user_id`, `id`, `conversation_id`, `professional_id`, `status`).
4. **Non-Blocking Gemini Emotion Analysis + Timeout** — [ai_service.py](file:///c:/Users/ADMIN/.gemini/antigravity/scratch/mind-trace-ai/backend/app/services/ai_service.py) & [ai.py](file:///c:/Users/ADMIN/.gemini/antigravity/scratch/mind-trace-ai/backend/app/api/v1/ai.py): Added 20s HTTP timeout on `genai.Client` and offloaded `AIService.analyze_emotion` to `asyncio.to_thread`.
5. **Production Runtime Hardening** — [main.py](file:///c:/Users/ADMIN/.gemini/antigravity/scratch/mind-trace-ai/backend/app/main.py) & [config.py](file:///c:/Users/ADMIN/.gemini/antigravity/scratch/mind-trace-ai/backend/app/core/config.py):
   - Added `GZipMiddleware(minimum_size=1000)`.
   - Added `GET /ready` database readiness probe (`SELECT 1`).
   - Added per-IP sliding-window Rate Limit middleware (`180 req/min` general, `25 req/min` on `/auth/login`, `/auth/register`, `/ai/chat`).
   - Added `SKIP_STARTUP_DDL` env toggle for production containers.

### Frontend (Phase 3)
1. **Zero-Flash Optimistic Auth & Deduplicated `/auth/me`** — [AuthContext.tsx](file:///c:/Users/ADMIN/.gemini/antigravity/scratch/mind-trace-ai/frontend/src/features/auth/AuthContext.tsx): Hydrates cached user immediately on mount and deduplicates `/api/v1/auth/me` via an in-flight singleton promise + 60s verification window.
2. **Eliminated Duplicate Notification Fetches** — [Navbar.tsx](file:///c:/Users/ADMIN/.gemini/antigravity/scratch/mind-trace-ai/frontend/src/components/layout/Navbar.tsx): Changed `useEffect` dependency from `[user]` to `[user?.id]`.
3. **Eliminated Overlapping Chat Polling (`Pending` Rooms/Messages)** — [ConsultationChatView.tsx](file:///c:/Users/ADMIN/.gemini/antigravity/scratch/mind-trace-ai/frontend/src/components/chat/ConsultationChatView.tsx) & [messages/page.tsx](file:///c:/Users/ADMIN/.gemini/antigravity/scratch/mind-trace-ai/frontend/src/app/messages/page.tsx): Added `inFlight` lock, `document.visibilityState === "visible"` check, and 6-second interval.
4. **Lazy-Loaded Recharts Analytics + Skeleton** — [dashboard/page.tsx](file:///c:/Users/ADMIN/.gemini/antigravity/scratch/mind-trace-ai/frontend/src/app/dashboard/page.tsx): Dynamically imports `EmotionalTrendCharts` with `ssr: false` and a Calm Wellness loading skeleton.

### MVP Payment Guardrails (Phase 4)
- **Backend** ([config.py](file:///c:/Users/ADMIN/.gemini/antigravity/scratch/mind-trace-ai/backend/app/core/config.py), [vip.py](file:///c:/Users/ADMIN/.gemini/antigravity/scratch/mind-trace-ai/backend/app/api/v1/vip.py)): Set `PAYMENTS_ENABLED = False` and `PAYMENT_SIMULATION_ENABLED = False` by default; `POST /api/v1/vip/orders` returns `503` and `POST /api/v1/vip/simulate-payment` returns `403`. Existing VIP code is preserved intact.
- **Frontend** ([vip/page.tsx](file:///c:/Users/ADMIN/.gemini/antigravity/scratch/mind-trace-ai/frontend/src/app/vip/page.tsx)): Replaced unfinished checkout/simulation buttons with a clear "Thanh toán VIP đang tạm ngưng (MVP)" notice.

---

## 3. MVP Feature Readiness Matrix (Phase 4 & 6)

| Module | Status | Notes |
|---|---|---|
| Auth (Login / Register / JWT / RBAC) | **Ready** | Verified for `USER`, `PROFESSIONAL`, `ADMIN` |
| DASS-21 Screening & Safety Engine | **Ready** | High scores route strictly to `/support-centers` |
| Gemini AI Companion & Emotion Analysis | **Ready** | Non-blocking, 20s timeout, multi-model failover |
| Adaptive Wellness Plan | **Ready** | `test_adaptive_wellness_plan.py` PASSED |
| Emotion Journal (Fernet Encrypted) | **Ready** | Per-user SQL `WHERE user_id = ?`, zero shared cache |
| Community & Social Messenger | **Ready** | In-flight polling guard + Cloudinary uploads |
| Tarot & Numerology + Reader Booking | **Ready** | `test_repurpose_professional.py` PASSED |
| Professional Portal & Admin Moderation | **Ready** | Avatar upload + report/hide moderation verified |
| Bank / VIP Payment Checkout | **Temporarily Disabled (MVP)** | Locked via `PAYMENTS_ENABLED=false`; no self-grant possible |

---

## 4. Verification & Test Results (Phase 6)
- **Backend pytest**: `pytest tests/test_repurpose_professional.py tests/test_adaptive_wellness_plan.py -v` → **2 passed, 0 failed**.
- **Frontend TypeScript**: `pnpm exec tsc --noEmit` → **0 errors**.
- **Frontend Production Build**: `pnpm run build` → **49/49 routes compiled & generated cleanly**.
- **Database Integrity**: Live Neon Singapore PostgreSQL untouched (zero rows deleted, `alembic_version = 0005_repurpose_professional`).
