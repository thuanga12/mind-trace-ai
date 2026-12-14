# DEPLOYMENT_CHECKLIST.md — Mind Trace AI (Cloudflare Staging → Production)

Sử dụng checklist này trước mỗi lần deploy lên **Staging** và trước khi phê duyệt mở **Production** (không đổi DNS production khi chưa tick đủ các mục bắt buộc).

---

## 1. Pre-Deploy Security & Git Hygiene
- [x] `git status` sạch, không có file `.env`, `.env.local`, `.env.production`, hay file `*.db` trong staging area.
- [x] `.gitignore` chặn `.env`, `.env.*` (chỉ giữ `.env.example`), `node_modules/`, `.next/`, `.venv/`.
- [x] `git ls-files` xác nhận không có file `.env` thật nào từng bị track.
- [x] Không có `localhost:8000` hoặc `127.0.0.1:8000` hard-code trong `frontend/src/**`.
- [x] Tất cả lời gọi `fetch("/api/v1/...")` ở Frontend (`api.ts`, `AuthContext.tsx`, `community/page.tsx`, `screening/page.tsx`) đều đi qua `resolveApiUrl(...)` để gọi đúng `NEXT_PUBLIC_API_URL` khi deploy.
- [ ] Đã tạo `SECRET_KEY` ngẫu nhiên mới (>= 32 bytes) riêng cho Staging và riêng cho Production (không dùng default trong `config.py`).

## 2. Database (Neon PostgreSQL Singapore) & Backup
- [x] Neon project ở region Singapore (`aws-ap-southeast-1`) đã hoạt động, RTT warm ~39 ms.
- [x] Alembic đã ở head `0005_repurpose_professional` (5 migrations).
- [x] SQLAlchemy pool đã tinh chỉnh cho Neon (`pool_size=5`, `max_overflow=5`, `pool_pre_ping=True`, `pool_recycle=240`, TCP keepalives + `connect_timeout=10`).
- [x] `SKIP_STARTUP_DDL=true` trên Staging/Production để tránh chạy DDL ngoài kiểm soát khi container khởi động.
- [ ] Tạo **Neon Branch riêng** cho Staging (ví dụ `staging` branch từ `main`) để test không ảnh hưởng dữ liệu thật.
- [ ] Kiểm tra **Neon Point-in-Time Recovery (PITR) / Restore** hoạt động trên Neon Console trước khi mở cho người dùng thật.
- [ ] Tạo bản dump dự phòng (`pg_dump`) trước bất kỳ migration schema nào trong tương lai.

## 3. Backend (FastAPI + Docker + Cloudflare Containers)
- [x] Có `backend/Dockerfile` production (non-root user `appuser`, `python:3.11-slim`, `uvicorn`, `HEALTHCHECK`).
- [x] Có `backend/.dockerignore` loại trừ `.env*`, `.venv/`, `tests/`, `*.db`.
- [x] Có endpoint `GET /health` (liveness) và `GET /ready` (readiness kiểm tra `SELECT 1` trên Neon).
- [x] Có `GZipMiddleware` và per-IP Rate Limiting (`RATE_LIMIT_PER_MINUTE=180`, `AUTH_RATE_LIMIT_PER_MINUTE=25`).
- [x] Có `cloudflare/backend-worker/` cấu hình Cloudflare Containers + Worker proxy (`staging` & `production`).
- [ ] Đã cài đặt **Docker Desktop** (hoặc dùng CI remote build) để build image `backend/Dockerfile`.
- [ ] Đã nạp đủ 6 secrets vào Cloudflare Worker (`DATABASE_URL`, `SECRET_KEY`, `GEMINI_API_KEY`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`).
- [ ] Đã cấu hình `BACKEND_CORS_ORIGINS` khớp chính xác URL HTTPS của Frontend Staging (không dùng `*`).

## 4. Frontend (Next.js 14 + `vinext` on Cloudflare Workers)
- [x] `npx vinext check` đạt **94% compatible (0 issues)**.
- [x] `frontend/next.config.mjs` dùng `images.remotePatterns` (không còn `images.domains` deprecated) và không fallback về `127.0.0.1:8000` khi `NODE_ENV=production`.
- [x] `frontend/wrangler.jsonc` đã cấu hình sẵn môi trường `staging` và `production`.
- [x] `pnpm exec tsc --noEmit` đạt 0 lỗi.
- [x] `pnpm run build` build thành công toàn bộ routes.
- [x] Giữ nguyên giao diện **Calm Wellness** và **Light/Dark/System Mode**.

## 5. Payment Lock & MVP Safety
- [x] `PAYMENTS_ENABLED=false` và `PAYMENT_SIMULATION_ENABLED=false` mặc định ở Backend.
- [x] `POST /api/v1/vip/orders` trả `503` và `POST /api/v1/vip/simulate-payment` trả `403` (khi đã đăng nhập).
- [x] Nút thanh toán VIP trên `/vip` hiển thị trạng thái tạm hoãn (không tự cấp VIP, không xóa module VIP/Booking/Payment).
- [x] Luồng Tarot / Thần số học & Đặt lịch Reader đã có miễn trừ trách nhiệm rõ ràng và trang `/support-centers`.
- [x] Không còn nút hotline khẩn cấp cứng trên giao diện theo yêu cầu.

## 6. Staging Verification (Chạy ngay sau khi deploy Staging)
- [ ] `GET <BACKEND_STAGING_URL>/health` → HTTP 200.
- [ ] `GET <BACKEND_STAGING_URL>/ready` → HTTP 200 (`database: ok`).
- [ ] Đăng nhập & kiểm thử đủ 3 vai trò: **USER**, **PROFESSIONAL (Reader)**, **ADMIN**.
- [ ] Kiểm thử các luồng cốt lõi trên Staging:
  - [ ] Login / Register / Logout / F5 reload giữ phiên đăng nhập.
  - [ ] DASS-21 Screening & lưu kết quả.
  - [ ] Gemini AI Chat & Phân tích cảm xúc AI (timeout 25s, không treo UI).
  - [ ] Nhật ký (Journal) & Chỉ số thư thái tuần thật từ PostgreSQL.
  - [ ] Cộng đồng (Community) & tải ảnh lên Cloudinary.
  - [ ] Tarot / Thần số học & đặt lịch / chat 1-1 với Reader (không lỗi Pending).
  - [ ] Admin: duyệt Reader, quản lý lịch đăng ký Reader, kiểm duyệt cộng đồng.
- [ ] Kiểm thử cô lập dữ liệu: Tài khoản A không xem được nhật ký / AI Chat / tin nhắn 1-1 của Tài khoản B.
- [ ] Đo độ trễ Cold Start và Warm Start trên Staging URL.

## 7. Security, Monitoring & Rollback Plan
- [ ] Cloudflare SSL/TLS đặt ở chế độ **Full (strict)** + **Always Use HTTPS**.
- [ ] Bật **Cloudflare WAF Rate Limiting** cho `/api/v1/auth/*` và `/api/v1/ai/*`.
- [ ] Bật **Workers Observability / Logs** trên Cloudflare Dashboard để theo dõi lỗi 5xx.
- [ ] Xác nhận quy trình Rollback nhanh:
  - Frontend / Backend Worker: `npx wrangler rollback --env staging` (hoặc trên Dashboard → **Deployments → Rollback**).
  - Database: Neon Console → **Branches → Restore** về mốc thời gian trước sự cố.
