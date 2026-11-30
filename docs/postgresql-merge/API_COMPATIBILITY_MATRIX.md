# API_COMPATIBILITY_MATRIX.md — Ma Trận Tương Thích API Frontend Project A

> **Nguyên tắc vàng (Phase 5):** Frontend Project A (`frontend/src/lib/api.ts`, `adminApi.ts`, `professionalApi.ts`, `AuthContext.tsx` và 47 trang) là nguồn chuẩn trải nghiệm người dùng. Backend PostgreSQL mới **PHẢI giữ nguyên response contract phẳng (flat JSON)** của Project A để không phá vỡ bất kỳ trang frontend nào.

---

## 1. So Sánh Hợp Đồng Giao Tiếp Tổng Thể

| Tiêu chí | Project A (Frontend đang gọi) | Project B (`API_CONTRACT.md` v1.1) | Quyết định hợp nhất |
| --- | --- | --- | --- |
| **Response thành công** | Flat JSON (`{ access_token, user }`, `[...]`, `{ items, total }`) | Envelope `{ success: true, data: ..., meta: ... }` | **Giữ Flat JSON của A** (không bật `EnvelopeAndRequestIDMiddleware` ở Phase này) |
| **Response lỗi** | `{ "detail": "..." }` | `{ "success": false, "error": { code, message, ... } }` | **Giữ `{ "detail": "..." }` của A** |
| **Authentication** | `Authorization: Bearer <jwt>` từ `localStorage` | Bearer trong RAM + HttpOnly `refresh_token` cookie | **Giữ Bearer JWT của A**; bổ sung `/auth/refresh` tùy chọn không phá vỡ luồng cũ |
| **CSRF Header** | Không gửi `X-CSRF-Token` | Bắt buộc `X-CSRF-Token` mọi POST/PATCH/DELETE | **Không bật bắt buộc CSRF** với Bearer token để không làm hỏng các nút gọi API của Frontend A |
| **CORS** | `BACKEND_CORS_ORIGINS` + Next.js rewrite `/api/v1/:path*` | Next.js rewrite `/api/v1/:path*` | Giữ nguyên Next.js rewrite + `BACKEND_CORS_ORIGINS` |
| **ID Type** | Chuỗi (`string`: ObjectId 24 hex hoặc `pro_...` / UUID) | UUID v4 `string(36)` | Frontend A chỉ dùng `string` (không parse ObjectId) → **tương thích 100% với UUID string** |
| **Datetime** | ISO-8601 UTC string | ISO-8601 UTC string | Tương thích 100% |

---

## 2. Kiểm Kê Toàn Bộ Endpoints Frontend Project A Đang Gọi

| Nhóm | Endpoint (Project A) | Caller Frontend | Có ở Project B? | Trạng thái sau gộp |
| --- | --- | --- | --- | --- |
| **Auth** | `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `GET /api/v1/auth/me` | `AuthContext.tsx`, `login/page.tsx`, `register/page.tsx` | Có (khác envelope) | Giữ contract A, chuyển lưu PostgreSQL |
| **Profile** | `GET/PUT /api/v1/profile`, `POST /api/v1/profile/avatar` | `profile/page.tsx` | Không đầy đủ | Giữ contract A, chuyển PostgreSQL |
| **Screening / DASS-21** | `GET /api/v1/questionnaires`, `GET /api/v1/questionnaires/{code}`, `POST /api/v1/questionnaires/dass-stress/submit`, `POST /api/v1/questionnaires/quick/submit`, `POST /api/v1/questionnaires/{code}/submit`, `POST /api/v1/questionnaires/incomplete`, `POST /api/v1/questionnaires/research/sample`, `GET /api/v1/questionnaires/user/results` | `screening/page.tsx`, `history/page.tsx` | Thiếu DASS-21 & research samples | Giữ nguyên 100% contract A, chuyển PostgreSQL |
| **Dashboard** | `GET /api/v1/dashboard/overview?days=7\|30`, `POST /api/v1/dashboard/checkin` | `EmotionalTrendCharts.tsx`, `EmotionalCheckinCard.tsx` | Có (khác envelope) | Giữ contract A + tối ưu `local_day` từ B |
| **AI Companion & NLP** | `POST /api/v1/ai/chat`, `GET /api/v1/ai/conversations`, `GET /api/v1/ai/conversations/{id}/messages`, `DELETE /api/v1/ai/conversations/{id}`, `POST /api/v1/ai/analyze-emotion`, `GET /api/v1/ai/user/results` | `companion/page.tsx`, `ai-analysis/page.tsx`, `history/page.tsx` | B dùng mock stub | Giữ **Gemini thật** & contract A, chuyển PostgreSQL + mã hóa `ai_messages.content` |
| **Journals** | `GET/POST/PUT/DELETE /api/v1/journals` | `journal/page.tsx` | Có (khác envelope) | Giữ contract A + Fernet encrypt `content` từ B |
| **Community** | `GET/POST/DELETE /api/v1/community/posts`, `POST /api/v1/community/posts/{id}/like`, `POST /api/v1/community/posts/{id}/comments`, `POST /api/v1/community/posts/{id}/report`, `POST /api/v1/community/upload-image` | `community/page.tsx` | B thiếu Cloudinary & pre-moderation | Giữ contract A + Cloudinary metadata trong PostgreSQL |
| **Experts & Booking** | `GET /api/v1/professionals`, `POST /api/v1/professionals/appointments`, `GET /api/v1/professionals/appointments/me`, `PATCH /api/v1/professionals/appointments/{id}/cancel` | `experts/page.tsx`, `appointments/page.tsx` | Một phần | Giữ contract A, chuyển PostgreSQL |
| **Consultation Chat 1-1** | `GET /api/v1/consultation-chat/rooms`, `GET/POST /api/v1/consultation-chat/rooms/{id}/messages` | `ConsultationChatView.tsx` (`/chat`, `/professional/chat`) | **Không có** | Giữ contract A, chuyển PostgreSQL (`UNIQUE(user_id, professional_id)`) |
| **Social Messenger** | `GET /api/v1/social/users/search`, `POST/GET /api/v1/social/friends/*`, `GET/POST /api/v1/social/messages/*` | `messages/page.tsx` | **Không có** | Giữ contract A, chuyển PostgreSQL |
| **Professional Portal** | `GET /api/v1/professional/stats`, `GET/PUT /api/v1/professional/profile`, `GET/PUT /api/v1/professional/schedule`, `GET/PATCH /api/v1/professional/appointments/*`, `GET/POST /api/v1/professional/clients/*` | `professionalApi.ts` (6 trang `/professional/*`) | **Không có** | Giữ contract A, chuyển PostgreSQL |
| **Admin Portal** | `GET /api/v1/admin/overview`, `/users/*`, `/professionals/*`, `/moderation/*`, `/appointments`, `/conversations/*`, `/ai/stats`, `/ai/conversations/*`, `/screening/summary`, `/vip/orders`, `/notifications/broadcast`, `/audit-logs` | `adminApi.ts` (12 trang `/admin/*`) | **Không có** | Giữ contract A & RBAC, chuyển PostgreSQL |
| **Tarot / Numerology / VIP / Notifications** | `/api/v1/tarot/*` (gồm `/daily/status`, `/daily/draw`), `/api/v1/numerology/*`, `/api/v1/vip/*`, `/api/v1/notifications/*` | `tarot/page.tsx`, `DailyTarotExperience.tsx`, `numerology/page.tsx`, `vip/page.tsx`, `Navbar.tsx` | Thiếu daily tarot & VIP | Giữ contract A, chuyển PostgreSQL |

---

## 3. Kế Hoạch Contract Tests

Mỗi giai đoạn chuyển router sang PostgreSQL sẽ có bộ test xác nhận:
1. HTTP status code (`200`, `201`, `400`, `401`, `403`, `404`, `422`, `429`) khớp 100% với Frontend A.
2. Cấu trúc JSON key (flat object / list / `{ items, total }`) khớp `api.ts`, `adminApi.ts`, `professionalApi.ts`, `AuthContext.tsx`.
3. Không có trường dữ liệu nhạy cảm (`hashed_password`, nội dung chat trong API thống kê Admin) bị rò rỉ.
