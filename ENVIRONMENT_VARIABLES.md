# ENVIRONMENT_VARIABLES.md — Mind Trace AI

> **Bảo mật tuyệt đối**: Tài liệu này **CHỈ liệt kê tên biến môi trường, kiểu dữ liệu, phạm vi sử dụng và giá trị mẫu an toàn**. Tuyệt đối **KHÔNG** ghi API Key, mật khẩu, chuỗi kết nối database hoặc JWT secret thật vào file này hay commit lên GitHub.

---

## 1. Backend Environment Variables (FastAPI)

Các biến có đánh dấu **Secret** phải được cấu hình qua `wrangler secret put <NAME> --env staging` (hoặc `--env production`) hoặc Cloudflare Dashboard (**Workers & Pages → Settings → Variables and Secrets → Add → Secret**), **không** ghi vào `wrangler.jsonc` hay `Dockerfile`.

### 1.1. Core & Authentication

| Tên biến | Bắt buộc | Loại | Mô tả | Giá trị mẫu Staging | Giá trị mẫu Production |
|---|---|---|---|---|---|
| `ENV` | Có | Plain var | Môi trường chạy (`development`, `staging`, `production`) | `staging` | `production` |
| `PROJECT_NAME` | Không | Plain var | Tên hiển thị dự án | `Mind Trace AI (Staging)` | `Mind Trace AI` |
| `API_V1_STR` | Không | Plain var | Prefix API v1 | `/api/v1` | `/api/v1` |
| `SECRET_KEY` | **Có** | **Secret** | Khóa ký JWT (tối thiểu 32 byte ngẫu nhiên, tạo bằng `openssl rand -hex 32`) | *(Secret qua Wrangler)* | *(Secret riêng cho Prod)* |
| `ALGORITHM` | Không | Plain var | Thuật toán ký JWT | `HS256` | `HS256` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Không | Plain var | Thời hạn JWT (phút), mặc định 7 ngày | `10080` | `10080` |

### 1.2. Database (Neon PostgreSQL Singapore)

| Tên biến | Bắt buộc | Loại | Mô tả | Giá trị mẫu Staging | Giá trị mẫu Production |
|---|---|---|---|---|---|
| `DATABASE_BACKEND` | Có | Plain var | Loại database (`postgresql`) | `postgresql` | `postgresql` |
| `DATABASE_URL` | **Có** | **Secret** | Chuỗi kết nối Neon **pooled** (`-pooler` + `?sslmode=require`), khuyến nghị dùng **Neon branch riêng** cho staging | *(Secret: Neon Staging Branch URL)* | *(Secret: Neon Main Branch URL)* |
| `SKIP_STARTUP_DDL` | Khuyến nghị | Plain var | Đặt `true` trên Staging/Production để không tự chạy DDL lúc khởi động container (chỉ chạy Alembic thủ công sau khi kiểm tra) | `true` | `true` |

### 1.3. CORS & Rate Limiting

| Tên biến | Bắt buộc | Loại | Mô tả | Giá trị mẫu Staging | Giá trị mẫu Production |
|---|---|---|---|---|---|
| `BACKEND_CORS_ORIGINS` | **Có** | Plain var (JSON array) | Danh sách origin frontend được phép gọi API kèm cookie/Authorization. Tuyệt đối **không** dùng `["*"]` | `["https://mind-trace-ai-staging.<subdomain>.workers.dev"]` | `["https://app.yourdomain.com"]` |
| `RATE_LIMIT_PER_MINUTE` | Không | Plain var | Giới hạn request chung / IP / phút | `180` | `180` |
| `AUTH_RATE_LIMIT_PER_MINUTE` | Không | Plain var | Giới hạn request `/auth/*` / IP / phút (chống brute-force) | `25` | `25` |

### 1.4. AI Service (Google Gemini — Backend-only)

| Tên biến | Bắt buộc | Loại | Mô tả | Giá trị mẫu Staging | Giá trị mẫu Production |
|---|---|---|---|---|---|
| `AI_PROVIDER` | Có | Plain var | Nhà cung cấp AI (`gemini` hoặc `mock`) | `gemini` | `gemini` |
| `GEMINI_API_KEY` | **Có** | **Secret** | API key Google Gemini (chỉ tồn tại ở Backend, không bao giờ đưa sang Frontend) | *(Secret qua Wrangler)* | *(Secret qua Wrangler)* |
| `GEMINI_MODEL` | Không | Plain var | Model Gemini cho AI Chat & phân tích cảm xúc | `gemini-2.5-flash` | `gemini-2.5-flash` |
| `AI_MODEL_NAME` | Không | Plain var | Model mặc định dự phòng | `gemini-2.5-flash` | `gemini-2.5-flash` |
| `GEMINI_TIMEOUT_SECONDS` | Không | Plain var | Timeout gọi Gemini API (giây) | `25` | `25` |
| `AI_CHAT_RATE_LIMIT_MAX` | Không | Plain var | Số tin nhắn AI tối đa trong 1 cửa sổ thời gian | `20` | `20` |
| `AI_CHAT_RATE_LIMIT_WINDOW_MINUTES` | Không | Plain var | Độ dài cửa sổ rate-limit AI Chat (phút) | `10` | `10` |

### 1.5. Media Storage (Cloudinary — Backend-only)

| Tên biến | Bắt buộc | Loại | Mô tả | Giá trị mẫu Staging | Giá trị mẫu Production |
|---|---|---|---|---|---|
| `CLOUDINARY_CLOUD_NAME` | **Có** | **Secret** / Plain | Tên cloud Cloudinary | *(Secret qua Wrangler)* | *(Secret qua Wrangler)* |
| `CLOUDINARY_API_KEY` | **Có** | **Secret** | API Key Cloudinary | *(Secret qua Wrangler)* | *(Secret qua Wrangler)* |
| `CLOUDINARY_API_SECRET` | **Có** | **Secret** | API Secret Cloudinary | *(Secret qua Wrangler)* | *(Secret qua Wrangler)* |
| `CLOUDINARY_FOLDER` | Không | Plain var | Thư mục lưu ảnh trên Cloudinary | `mind-trace-ai/staging` | `mind-trace-ai/community` |

### 1.6. Payment Feature Flags (MVP Lock)

| Tên biến | Bắt buộc | Loại | Mô tả | Giá trị mẫu Staging | Giá trị mẫu Production |
|---|---|---|---|---|---|
| `PAYMENTS_ENABLED` | **Có** | Plain var | Khóa thanh toán VIP/chuyển khoản chưa hoàn thiện. **Bắt buộc `false`** cho MVP | `false` | `false` |
| `PAYMENT_SIMULATION_ENABLED` | **Có** | Plain var | Tắt giả lập thanh toán VIP. **Bắt buộc `false`** trên Staging & Production | `false` | `false` |
| `VIP_PLAN_PRICE` | Không | Plain var | Giá hiển thị tham khảo (VND) | `99000` | `99000` |
| `VIP_PLAN_DURATION_DAYS` | Không | Plain var | Số ngày VIP | `30` | `30` |

### 1.7. Encryption & Privacy Keys (Tùy chọn nâng cao)

| Tên biến | Bắt buộc | Loại | Mô tả |
|---|---|---|---|
| `FIELD_ENCRYPTION_KEY` | Tùy chọn | **Secret** | Khóa mã hóa trường nhạy cảm (Fernet / AES) |
| `BLIND_INDEX_KEY` | Tùy chọn | **Secret** | Khóa HMAC blind-index |
| `ANALYTICS_SECRET` | Tùy chọn | **Secret** | Khóa băm ẩn danh analytics |
| `AUDIT_HASH_KEY` | Tùy chọn | **Secret** | Khóa ký audit log |

---

## 2. Frontend Environment Variables (Next.js 14 / `vinext` on Cloudflare Workers)

> **Lưu ý bảo mật**: Mọi biến bắt đầu bằng `NEXT_PUBLIC_` sẽ được nhúng vào bundle trình duyệt. **Tuyệt đối không** đặt API Key (Gemini, Cloudinary, DB, JWT) với tiền tố `NEXT_PUBLIC_`.

| Tên biến | Bắt buộc | Loại | Mô tả | Giá trị mẫu Staging | Giá trị mẫu Production |
|---|---|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | **Có** | Plain var | URL HTTPS công khai của Backend Worker/Container (không có dấu `/` cuối). Khi deploy, Frontend gọi trực tiếp URL này, **không** fallback về `localhost:8000` | `https://mind-trace-api-staging.<subdomain>.workers.dev` | `https://api.yourdomain.com` |
| `BACKEND_URL` | Tùy chọn (server-side) | Plain var | URL Backend dùng cho Next.js server rewrites (nếu chạy Next.js server proxy) | `https://mind-trace-api-staging.<subdomain>.workers.dev` | `https://api.yourdomain.com` |
| `NODE_ENV` | Tự động | Plain var | Tự đặt `production` khi build | `production` | `production` |

---

## 3. Cloudflare Worker Proxy (`cloudflare/backend-worker/wrangler.jsonc`)

Worker proxy truyền các Secret của Worker vào FastAPI Container qua `envVars` trong `cloudflare/backend-worker/src/index.ts`. Các secret cần thiết lập cho Worker backend gồm:
1. `DATABASE_URL`
2. `SECRET_KEY`
3. `GEMINI_API_KEY`
4. `CLOUDINARY_CLOUD_NAME`
5. `CLOUDINARY_API_KEY`
6. `CLOUDINARY_API_SECRET`
7. `BACKEND_CORS_ORIGINS` (có thể đặt plain var trong `wrangler.jsonc` hoặc secret)

Kiểm tra nhanh danh sách biến đã khai báo trên Cloudflare (không in giá trị):
```powershell
npx wrangler secret list --env staging
```
