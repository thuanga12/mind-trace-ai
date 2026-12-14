# CLOUDFLARE_DEPLOYMENT_GUIDE.md — Mind Trace AI

Hướng dẫn từng bước triển khai **Mind Trace AI** (Frontend Next.js 14 + Backend FastAPI + Neon PostgreSQL Singapore) lên **Cloudflare** theo nguyên tắc **Staging trước, Production sau**, không hard-code secret và không tự kích hoạt gói trả phí.

---

## 0. Kiến trúc & Chi phí (Minh bạch trước khi deploy)

| Thành phần | Công nghệ triển khai | Gói Cloudflare yêu cầu | Ghi chú |
|---|---|---|---|
| **Frontend** (`frontend/`) | **Cloudflare Workers + `vinext`** (`94% compatible`, 0 issues với Next.js 14) | **Workers Free (\$0/tháng)** | Chạy ngay trên URL công khai `*.workers.dev` |
| **Database** | **Neon PostgreSQL (Singapore `aws-ap-southeast-1`)** | **Neon Free (\$0/tháng)** | Đã migrate xong, RTT warm ~39 ms |
| **Media** | **Cloudinary** | **Free Tier (\$0/tháng)** | Lưu ảnh cộng đồng & ảnh đại diện Reader |
| **Backend (Phương án A — Khuyến nghị khi sẵn sàng)** | **Cloudflare Containers + Worker Proxy** (`cloudflare/backend-worker/`) | **Workers Paid (\$5/tháng)** | Cần cài **Docker Desktop** trên máy để build & push image |
| **Backend (Phương án B — \$0 ngay hôm nay để test Staging)** | Chạy FastAPI local + **Cloudflare Tunnel (`cloudflared`)** hoặc deploy `backend/Dockerfile` lên **Render / Azure Container Apps Free Grant** | **\$0/tháng** | Dùng được ngay khi chưa bật Workers Paid hoặc chưa cài Docker |

> **Quan trọng**: Hệ thống **không** tự kích hoạt gói trả phí nào. Bạn có thể deploy **Frontend lên Cloudflare Workers Free (\$0)** trước, và chọn Phương án A hoặc B cho Backend tùy nhu cầu.

---

## 1. Chuẩn bị trước khi deploy (Chạy trên máy Windows)

### Bước 1.1: Kiểm tra công cụ & đăng nhập Cloudflare
Mở PowerShell tại thư mục dự án `C:\Users\ADMIN\.gemini\antigravity\scratch\mind-trace-ai`:

```powershell
# 1. Kiểm tra Wrangler CLI (đã xác nhận 4.171.0)
npx wrangler --version

# 2. Đăng nhập tài khoản Cloudflare (mở trình duyệt để bấm Allow)
npx wrangler login

# 3. Kiểm tra trạng thái đăng nhập & Account ID
npx wrangler whoami
```

### Bước 1.2: Tạo nhánh Neon riêng cho Staging (Khuyến nghị)
Để test Staging không làm ảnh hưởng dữ liệu chính:
```powershell
npx neon@latest branches create --name staging
npx neon@latest connection-string staging --pooled
```
Copy chuỗi kết nối `postgresql://...-pooler...?sslmode=require` (lưu tạm để nạp vào Cloudflare Secret ở Bước 2, **không** lưu vào Git).

### Bước 1.3: Chạy script kiểm tra tự động trước deploy
```powershell
.\scripts\deploy-staging.ps1
```

---

## 2. Triển khai Backend (FastAPI)

### Phương án A: Cloudflare Containers + Worker Proxy (Workers Paid + Docker Desktop)

> **Điều kiện tiên quyết**:
> 1. Cài đặt **Docker Desktop for Windows** và mở cho đến khi `docker info` chạy thành công.
> 2. Trên Cloudflare Dashboard, tài khoản đã bật **Workers Paid (\$5/tháng)** (Cloudflare Containers yêu cầu gói này).

1. **Test Docker image cục bộ trước khi đẩy lên Cloudflare**:
   ```powershell
   docker build -t mind-trace-backend:staging ./backend
   docker run --rm -p 8000:8000 --env-file ./backend/.env mind-trace-backend:staging
   ```
   Mở tab PowerShell khác kiểm tra:
   ```powershell
   curl.exe -s http://127.0.0.1:8000/health
   curl.exe -s http://127.0.0.1:8000/ready
   ```
   Cả hai phải trả về HTTP `200`.

2. **Cài dependencies cho Backend Worker**:
   ```powershell
   cd cloudflare\backend-worker
   npm install
   ```

3. **Nạp các Secret vào Cloudflare (Staging)** — mỗi lệnh sẽ yêu cầu bạn dán giá trị secret:
   ```powershell
   npx wrangler secret put DATABASE_URL --env staging
   npx wrangler secret put SECRET_KEY --env staging
   npx wrangler secret put GEMINI_API_KEY --env staging
   npx wrangler secret put CLOUDINARY_CLOUD_NAME --env staging
   npx wrangler secret put CLOUDINARY_API_KEY --env staging
   npx wrangler secret put CLOUDINARY_API_SECRET --env staging
   ```
   *(Tạo `SECRET_KEY` ngẫu nhiên bằng Python nếu cần: `python -c "import secrets; print(secrets.token_urlsafe(48))"`)*

4. **Deploy Backend Staging**:
   ```powershell
   npx wrangler deploy --env staging
   ```
   Ghi lại URL kết quả, ví dụ:
   `https://mind-trace-api-staging.<your-subdomain>.workers.dev`

5. **Kiểm tra Backend Staging**:
   ```powershell
   curl.exe -s https://mind-trace-api-staging.<your-subdomain>.workers.dev/health
   curl.exe -s https://mind-trace-api-staging.<your-subdomain>.workers.dev/ready
   ```

---

### Phương án B: Không cần trả phí ngay (\$0 — Cloudflare Tunnel hoặc Azure Container Apps)

Nếu bạn muốn thử URL công khai **ngay lập tức với \$0** mà chưa bật Workers Paid hay chưa cài Docker:

1. Chạy FastAPI trên máy như bình thường:
   ```powershell
   cd backend
   .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
   ```
2. Mở một cửa sổ PowerShell khác và chạy **Cloudflare Quick Tunnel** (miễn phí):
   ```powershell
   winget install Cloudflare.cloudflared
   cloudflared tunnel --url http://127.0.0.1:8000
   ```
   Cloudflare sẽ cấp ngay một URL HTTPS công khai dạng `https://xxxx.trycloudflare.com` (trỏ thẳng vào FastAPI của bạn). Dùng URL này làm `NEXT_PUBLIC_API_URL` ở Bước 3 để test Staging.

*(Khi chuyển lâu dài sang Azure sau này, chỉ cần build `backend/Dockerfile` lên Azure Container Apps region **Southeast Asia / Singapore** và trỏ `NEXT_PUBLIC_API_URL` sang URL của Azure).*

---

## 3. Triển khai Frontend (Next.js 14 + `vinext` lên Cloudflare Workers Free)

1. **Cập nhật `NEXT_PUBLIC_API_URL` cho Staging**:
   Mở file `frontend/wrangler.jsonc`, sửa `env.staging.vars.NEXT_PUBLIC_API_URL` thành URL Backend Staging thực tế bạn vừa nhận ở Bước 2 (ví dụ `https://mind-trace-api-staging.<your-subdomain>.workers.dev`).

2. **Deploy Frontend Staging bằng `vinext`**:
   ```powershell
   cd frontend
   $env:NEXT_PUBLIC_API_URL = "https://mind-trace-api-staging.<your-subdomain>.workers.dev"
   npx vinext deploy --env staging
   ```
   Cloudflare sẽ trả về URL Frontend công khai, ví dụ:
   `https://mind-trace-ai-staging.<your-subdomain>.workers.dev`

3. **Cập nhật CORS ở Backend cho khớp Frontend Staging URL**:
   - Mở `cloudflare/backend-worker/wrangler.jsonc` → mục `env.staging.vars.BACKEND_CORS_ORIGINS`, điền chính xác URL Frontend Staging (dạng JSON array):
     ```json
     "BACKEND_CORS_ORIGINS": "[\"https://mind-trace-ai-staging.<your-subdomain>.workers.dev\"]"
     ```
   - Chạy lại `npx wrangler deploy --env staging` trong `cloudflare/backend-worker` (hoặc cập nhật `BACKEND_CORS_ORIGINS` trong `backend/.env` nếu dùng Phương án B).

---

## 4. Các nút cần bấm trên Cloudflare Dashboard

Sau khi chạy xong lệnh deploy, truy cập **https://dash.cloudflare.com** và thực hiện các thao tác sau:

### 4.1. Kiểm tra Workers & Biến môi trường
1. Ở menu trái, bấm **Compute (Workers)** → **Workers & Pages**.
2. Bấm vào **`mind-trace-ai-staging`** (Frontend) và **`mind-trace-api-staging`** (Backend).
3. Vào tab **Settings** → **Variables and Secrets**:
   - Xác nhận các Secret (`DATABASE_URL`, `SECRET_KEY`, `GEMINI_API_KEY`, `CLOUDINARY_*`) hiển thị biểu tượng ổ khóa (**Encrypted**).
   - Xác nhận `PAYMENTS_ENABLED = false` và `PAYMENT_SIMULATION_ENABLED = false`.

### 4.2. Bật Observability & Xem Logs lỗi
1. Trong từng Worker (`mind-trace-api-staging` và `mind-trace-ai-staging`), bấm tab **Observability** → **Logs**.
2. Bấm **Enable Workers Logs** để lưu và xem log HTTP 4xx/5xx theo thời gian thực.

### 4.3. Gắn Custom Domain & Bảo mật (Chỉ làm khi sẵn sàng lên Production)
> Không đổi DNS Production khi chưa kiểm thử xong Staging!

1. Chọn domain của bạn trên Cloudflare Dashboard.
2. Vào **SSL/TLS** → **Overview** → chọn chế độ **Full (strict)**.
3. Vào **SSL/TLS** → **Edge Certificates** → bật **Always Use HTTPS**.
4. Vào **Security** → **WAF** → **Rate limiting rules** → bấm **Create rule**:
   - Tên rule: `Protect Auth & AI Endpoints`
   - Điều kiện: `URI Path` contains `/api/v1/auth/` **OR** `URI Path` contains `/api/v1/ai/`
   - Ngưỡng: `30 requests` trong `1 minute` → Action: **Block** (hoặc **Managed Challenge**).
   - Bấm **Deploy**.
5. Vào **Workers & Pages** → chọn Worker Production → tab **Settings** → **Domains & Routes** → bấm **Add** → **Custom Domain**:
   - Frontend: `app.yourdomain.com`
   - Backend: `api.yourdomain.com`

---

## 5. Quy trình Rollback nhanh (Khi Staging/Production gặp sự cố)

### Rollback Frontend hoặc Backend Worker (dưới 30 giây)
- **Bằng CLI**:
  ```powershell
  npx wrangler rollback --env staging
  ```
- **Bằng Dashboard**:
  Vào **Workers & Pages** → chọn Worker → tab **Deployments** → bấm dấu `...` ở bản deploy ổn định trước đó → bấm **Rollback to this deployment**.

### Rollback Database (Neon PostgreSQL)
1. Truy cập **https://console.neon.tech** → chọn project **`mind-trace-sg`**.
2. Vào **Branches** → chọn branch cần khôi phục → bấm **Restore**.
3. Chọn mốc thời gian trước khi xảy ra sự cố (Neon hỗ trợ Point-in-Time Restore) và xác nhận.
