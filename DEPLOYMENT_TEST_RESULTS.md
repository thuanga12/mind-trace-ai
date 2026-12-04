# DEPLOYMENT_TEST_RESULTS.md — Mind Trace AI (Pre-Deploy & Verification Report)

Báo cáo tổng hợp kết quả kiểm thử thực tế trên nhánh `integration/postgresql-merge` trước khi triển khai Staging lên Cloudflare. Mọi số liệu dưới đây đều đo trực tiếp trên môi trường máy phát triển kết nối Neon PostgreSQL Singapore (`aws-ap-southeast-1`).

---

## 1. Phase 1 — Pre-Deploy Check

| Hạng mục kiểm tra | Trạng thái | Chi tiết thực tế |
|---|---|---|
| **Git & `.gitignore`** | **PASS** | `.gitignore` chặn `.env`, `.env.*` (chỉ giữ `.env.example`), `node_modules/`, `.next/`, `.venv/`. |
| **Secrets trên GitHub** | **PASS** | `git ls-files` xác nhận **0 file `.env` thật** bị track trong lịch sử Git. |
| **Hard-coded `localhost:8000`** | **PASS** | Quét toàn bộ `frontend/src/**/*.{ts,tsx}`: **0 dòng** gọi cứng `localhost:8000` hay `127.0.0.1:8000`. Tất cả `fetch("/api/v1/...")` (`api.ts`, `AuthContext.tsx`, `community/page.tsx`, `screening/page.tsx`) đã bọc qua `resolveApiUrl(...)`. |
| **Database Engine & Pooling (Neon SG)** | **PASS** | Neon PostgreSQL 18 Singapore (`aws-ap-southeast-1`), Alembic head `0005_repurpose_professional`. SQLAlchemy pool: `pool_size=5`, `max_overflow=5`, `pool_pre_ping=True`, `pool_recycle=240`, TCP keepalives + `connect_timeout=10`. |
| **Lỗi Pending `rooms/messages`** | **PASS** | Đã xử lý triệt để: bỏ N+1 & write-on-read storm (SQL giảm 34 → 9 cold / 28 → 7 warm), polling 6 giây có guard `inFlight` + `visibilityState` ở Frontend. |
| **Gemini & Cloudinary Config** | **PASS** | `database_url_set=True`, `gemini_api_key_set=True`, `cloudinary_set=True` (không lộ secret). |
| **Payment MVP Lock** | **PASS** | `PAYMENTS_ENABLED=False`, `PAYMENT_SIMULATION_ENABLED=False`. Nút mua VIP trên `/vip` đã khóa; module thanh toán vẫn được giữ nguyên trong codebase. |

---

## 2. Phase 2 — Backend Docker & Cloudflare Containers Check

| Hạng mục kiểm tra | Trạng thái | Chi tiết thực tế |
|---|---|---|
| **`backend/Dockerfile` & `backend/.dockerignore`** | **READY** | Production image `python:3.11-slim`, chạy non-root `appuser`, có `HEALTHCHECK` gọi `/health`, loại trừ `.env*`, `.venv/`, `tests/`, `*.db`. |
| **Cloudflare Worker Proxy** | **READY** | Đã tạo `cloudflare/backend-worker/` (`package.json`, `wrangler.jsonc`, `src/index.ts`) hỗ trợ `staging` & `production`, truyền secrets qua `wrangler secret put`. |
| **Wrangler CLI** | **PASS** | `npx wrangler --version` → **`4.171.0`**. |
| **Local Docker Build/Run** | **BLOCKED (Thiếu công cụ trên máy)** | `docker --version` trả lỗi `The term 'docker' is not recognized` — máy Windows hiện tại **chưa cài Docker Desktop**. Cần cài Docker Desktop để build/test image cục bộ hoặc dùng Phương án B (Cloudflare Tunnel / Azure Container Apps) trong `CLOUDFLARE_DEPLOYMENT_GUIDE.md`. |
| **Cloudflare Plan Check** | **LƯU Ý** | Cloudflare Containers yêu cầu gói **Workers Paid (\$5/tháng)**. Hệ thống không tự kích hoạt gói trả phí; đã cung cấp phương án chạy **\$0** trong hướng dẫn. |

---

## 3. Phase 3 — Frontend (`vinext` & Next.js 14 Production Build)

| Hạng mục kiểm tra | Trạng thái | Chi tiết thực tế |
|---|---|---|
| **`npx vinext check`** | **PASS (94% compatible)** | **14 supported, 2 partial, 0 issues**. Imports `5/5`, Libraries `5/5`, App Router `42 pages / 3 layouts`, `rewrites` ✓. Đã sửa cảnh báo `images.domains` (deprecated) → `images.remotePatterns` trong `frontend/next.config.mjs`. |
| **TypeScript Check (`pnpm exec tsc --noEmit`)** | **PASS** | Exit code `0` — **0 lỗi kiểu dữ liệu**. |
| **Next.js Production Build (`pnpm run build`)** | **PASS** | Next.js `14.2.35`, build thành công **49/49 routes**, `First Load JS shared by all = 87.6 kB`, không còn cảnh báo deprecated. |
| **Frontend `wrangler.jsonc`** | **READY** | Đã tạo `frontend/wrangler.jsonc` cho `staging` & `production` với `NEXT_PUBLIC_API_URL`. |

---

## 4. Phase 4 & 5 — Automated Tests & Live API Smoke Results

### 4.1. Backend Pytest Suite (PostgreSQL Integration & Safety)
Lệnh: `cd backend; .\.venv\Scripts\python.exe -m pytest tests/test_repurpose_professional.py tests/test_adaptive_wellness_plan.py -v`

- `tests/test_repurpose_professional.py::test_full_tarot_numerology_workflow_and_isolation`: **PASSED**
  - Xác nhận quy trình Tarot/Numerology Reader, duyệt Admin, đặt lịch, chat 1-1, báo cáo vi phạm và **cô lập dữ liệu giữa các tài khoản**.
- `tests/test_adaptive_wellness_plan.py::test_adaptive_wellness_plan_all_safety_and_versioning_rules`: **PASSED**
  - Xác nhận lộ trình chăm sóc thích ứng, versioning và quy tắc an toàn sức khỏe tinh thần.
- Tổng kết: **2 passed in 21.52s**.

### 4.2. Live FastAPI Health, Readiness & Cold/Warm Latency (Neon Singapore)

| Endpoint | Cold Latency | Warm Latency | HTTP Status | Ghi chú |
|---|---:|---:|---:|---|
| `GET /health` | 139.1 ms | — | `200 OK` | Liveness check (không truy vấn DB) |
| `GET /ready` | 209.7 ms | 336.4 ms | `200 OK` | Readiness check (`SELECT 1` trực tiếp tới Neon Singapore) |
| `GET /api/v1/questionnaires` | 18.4 ms | **5.7 ms** | `200 OK` | Danh mục bảng hỏi DASS-21 / PHQ-9 / GAD-7 |
| `GET /api/v1/professionals` | 1252.2 ms | 432.1 ms | `200 OK` | Danh sách Reader đã duyệt (truy vấn Neon + cache công khai) |
| `POST /api/v1/vip/simulate-payment` (anon) | — | — | `401 Unauthorized` | Khóa bởi auth + `PAYMENT_SIMULATION_ENABLED=False` |

---

## 5. Các bước chờ người dùng xác nhận để hoàn tất Staging Public URL

Vì quá trình deploy lên tài khoản Cloudflare thật cần phiên đăng nhập cá nhân (`wrangler login`) và lựa chọn phương án Backend (Cloudflare Containers Paid vs Tunnel/Azure Free), chưa có dữ liệu hay DNS production nào bị thay đổi. Thực hiện theo đúng thứ tự trong [CLOUDFLARE_DEPLOYMENT_GUIDE.md](file:///c:/Users/ADMIN/.gemini/antigravity/scratch/mind-trace-ai/CLOUDFLARE_DEPLOYMENT_GUIDE.md) để đẩy Staging lên URL công khai.
