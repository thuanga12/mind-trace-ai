# FREE_CLOUD_DEPLOYMENT_GUIDE.md — Mind Trace AI (Cloudflare Workers Free + Render Free)

Hướng dẫn triển khai thử nghiệm công khai qua HTTPS hoàn toàn **miễn phí (\$0/tháng)**, **không cần bật máy tính cá nhân**, không dùng Cloudflare Tunnel, không cần Cloudflare Containers Paid, và giữ sẵn `backend/Dockerfile` để chuyển sang Azure Container Apps sau này.

---

## 1. Kiến trúc triển khai (\$0/tháng)

| Thành phần | Dịch vụ | Region | Chi phí |
|---|---|---|---|
| **Frontend** (Next.js 14) | **Cloudflare Workers Free** (`vinext` + `@vinext/cloudflare`) | Global Edge | **\$0** |
| **Backend** (FastAPI) | **Render Free Web Service** (Native Python 3.11.9 qua `render.yaml`) | **Singapore** | **\$0** |
| **Database** (PostgreSQL 18) | **Neon PostgreSQL** hiện có (`mind-trace-sg`) | **Singapore** (`aws-ap-southeast-1`) | **\$0** |
| **AI** | **Google Gemini API** (`gemini-2.5-flash`) | — | Free / theo quota hiện có |
| **Media** | **Cloudinary** | — | **\$0** |

> **Lưu ý trung thực về Render Free**:
> Render Free Web Service sẽ tự ngủ (spin down) sau ~15 phút không có request. Yêu cầu đầu tiên sau khi ngủ có thể mất 20–40 giây để khởi động lại. **Không dùng cron/ping định kỳ để né cơ chế ngủ.** Thay vào đó, Frontend đã được tích hợp sẵn thông báo Calm Wellness (`ColdStartNotice`) tự hiện khi request chờ quá 3,5 giây và tự ẩn ngay khi máy chủ thức dậy.

---

## 2. Bước 1 — Push code lên GitHub trước khi deploy Render

Đảm bảo nhánh `integration/postgresql-merge` đã được đẩy lên GitHub (hoặc merge vào nhánh bạn chọn trên Render):
```powershell
git push origin integration/postgresql-merge
```
*(Đã kiểm tra `.gitignore` và `git ls-files`: không có `.env`, không có secret nào trong commit.)*

---

## 3. Bước 2 — Deploy Backend (FastAPI) lên Render Free (Native Python)

Render sẽ đọc trực tiếp file [render.yaml](file:///c:/Users/ADMIN/.gemini/antigravity/scratch/mind-trace-ai/render.yaml) ở thư mục gốc:
- **Runtime**: Native Python `3.11.9` (không cần Docker; `backend/requirements.txt` 100% tương thích wheel Linux).
- **Region**: `singapore` (cùng khu vực với Neon Singapore → độ trễ SQL warm ~5–40 ms).
- **Root Directory**: `backend`
- **Build Command**: `pip install --upgrade pip && pip install -r requirements.txt`
- **Start Command**: `uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 1`
- **Health Check Path**: `/health`

### Thao tác trên Render Dashboard (`https://dashboard.render.com`)
1. Đăng nhập Render bằng GitHub → bấm **New +** → chọn **Blueprint**.
2. Chọn repository **`thuanga12/mind-trace-ai`** và nhánh **`integration/postgresql-merge`**.
3. Render sẽ tự nhận `render.yaml` với dịch vụ **`mind-trace-ai-api`** (Plan: **Free**, Region: **Singapore**).
4. Khi Render hỏi điền các biến `sync: false`, copy giá trị thật từ `backend/.env` của bạn (tuyệt đối không lưu lên Git):
   - `DATABASE_URL` → chuỗi Neon Singapore pooled (`postgresql://...-pooler...?sslmode=require`)
   - `GEMINI_API_KEY` → khóa Gemini API của bạn
   - `CLOUDINARY_CLOUD_NAME`
   - `CLOUDINARY_API_KEY`
   - `CLOUDINARY_API_SECRET`
   - `BACKEND_CORS_ORIGINS` → tạm điền `https://mind-trace-web-staging.<subdomain>.workers.dev` *(có thể nhập dạng dấu phẩy `https://a,https://b` hoặc JSON array `["https://a"]` — Backend hỗ trợ cả hai!)*
   *(Riêng `SECRET_KEY` đã cấu hình `generateValue: true` để Render tự sinh khóa ngẫu nhiên mạnh).*
5. Bấm **Apply** và chờ ~1–2 phút để Render build & khởi chạy.
6. Ghi lại **Backend HTTPS URL** Render cấp, ví dụ:
   `https://mind-trace-ai-api.onrender.com`

### Xác minh Backend Render hoạt động thực tế
```powershell
curl.exe -s https://mind-trace-ai-api.onrender.com/health
curl.exe -s https://mind-trace-ai-api.onrender.com/ready
```
Cả hai phải trả HTTP `200 OK` (`/ready` xác nhận kết nối trực tiếp Neon Singapore thành công).

---

## 4. Bước 3 — Deploy Frontend (Next.js 14) lên Cloudflare Workers Free (`vinext`)

`npx vinext check` đã xác nhận dự án đạt **94% compatible (14 supported, 2 partial, 0 issues)** với Next.js 14 App Router (42 pages, 3 layouts), và Wrangler CLI trên máy đã đăng nhập sẵn tài khoản Cloudflare của bạn.

1. Mở [frontend/wrangler.jsonc](file:///c:/Users/ADMIN/.gemini/antigravity/scratch/mind-trace-ai/frontend/wrangler.jsonc), đảm bảo `NEXT_PUBLIC_API_URL` khớp chính xác **Backend HTTPS URL** thực tế từ Render ở Bước 2 (ví dụ `https://mind-trace-ai-api.onrender.com`, không có dấu `/` cuối).
2. Chạy lệnh khởi tạo `vinext` (1 lần duy nhất nếu chưa có `vite.config.ts`) và deploy lên **Cloudflare Workers Free**:
   ```powershell
   cd frontend
   npx vinext init
   $env:NEXT_PUBLIC_API_URL = "https://mind-trace-ai-api.onrender.com"
   npx @vinext/cloudflare deploy
   ```
3. Ghi lại **Frontend HTTPS URL** Cloudflare cấp, ví dụ:
   `https://mind-trace-web.<your-subdomain>.workers.dev`

---

## 5. Bước 4 — Khóa chặt CORS & xác minh Auth Cross-Origin

1. Quay lại **Render Dashboard** → chọn service **`mind-trace-ai-api`** → tab **Environment**.
2. Sửa `BACKEND_CORS_ORIGINS` thành **đúng URL Frontend thực tế** vừa nhận ở Bước 3 (không có dấu `/` cuối, không dùng `*`), ví dụ:
   `https://mind-trace-web.<your-subdomain>.workers.dev`
3. Bấm **Save Changes** (Render tự reload trong vài giây).
4. **Cơ chế Auth & Cookie đã tối ưu sẵn cho Cross-Origin HTTPS**:
   - Khi `ENV=staging` hoặc `ENV=production`, `backend/app/api/v1/auth.py` tự động đặt cookie với `httponly=True`, `secure=True`, `samesite="none"` để hoạt động xuyên domain giữa `*.workers.dev` và `*.onrender.com`.
   - Song song đó, `fetchWithAuth` gửi kèm `Authorization: Bearer <token>` và `credentials: "include"`.

---

## 6. Checklist xác minh sau khi có 2 URL công khai
- [ ] Mở Frontend HTTPS URL trên trình duyệt (kể cả khi tắt backend local & không cần bật máy tính).
- [ ] Đăng nhập tài khoản **USER**, **PROFESSIONAL (Reader)** và **ADMIN** → F5 reload vẫn giữ phiên đăng nhập.
- [ ] Test **DASS-21**, **AI Chat (Gemini)**, **Phân tích cảm xúc**, **Journal**, **Community (upload ảnh Cloudinary)**, **Tarot**, **Numerology**, **Professional Chat 1-1** (không Pending), **Admin**.
- [ ] Kiểm tra `/vip` vẫn khóa thanh toán (`PAYMENTS_ENABLED=false`, `PAYMENT_SIMULATION_ENABLED=false`).
- [ ] Kiểm tra DevTools → Network: không có request nào gọi về `localhost:8000` hay `127.0.0.1:8000`.
