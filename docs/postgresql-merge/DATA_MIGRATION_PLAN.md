# DATA_MIGRATION_PLAN.md — Kế Hoạch Chuyển Dữ Liệu MongoDB Atlas → PostgreSQL

> **Nguyên tắc an toàn tuyệt đối (Phase 4):**
> 1. **KHÔNG xóa hoặc chỉnh sửa** dữ liệu trên MongoDB Atlas (`mind_trace_ai`).
> 2. **KHÔNG chạy migration lên dữ liệu production** khi chưa có backup xác minh, dry-run thành công, đối soát trên PostgreSQL test DB độc lập và được chủ dự án phê duyệt.
> 3. **KHÔNG ghi plaintext password, API key, nội dung nhật ký, tin nhắn chat hoặc dữ liệu sức khỏe vào log/báo cáo.**

---

## 1. Quy Trình 6 Bước Bắt Buộc

1. **Bước 1 — Sao lưu MongoDB Atlas:**
   - Xuất snapshot toàn bộ collections của database `mind_trace_ai` bằng script backup riêng (lưu ngoài git, có checksum SHA-256) hoặc MongoDB Atlas Cloud Snapshot.
2. **Bước 2 — Chuẩn bị PostgreSQL Test Database độc lập:**
   - Tạo database riêng `mind_trace_ai_pg_test`, chạy `alembic upgrade head` để dựng toàn bộ schema mới.
3. **Bước 3 — Chạy Dry-Run (`--dry-run`):**
   - Đọc toàn bộ collections từ MongoDB Atlas, kiểm tra schema, dữ liệu `null`/legacy, ánh xạ ID và báo cáo thống kê **mà không ghi vào PostgreSQL**.
4. **Bước 4 — Chạy Migration trên PostgreSQL Test DB (`--apply`):**
   - Thực thi theo thứ tự phụ thuộc khóa ngoại (Foreign Key order) bên dưới, có idempotency theo `legacy_mongo_id` (chạy lại không tạo trùng bản ghi).
5. **Bước 5 — Đối Soát Tự Động (Reconciliation):**
   - So sánh số lượng bản ghi từng collection nguồn vs bảng đích.
   - Kiểm tra toàn vẹn quan hệ: `users` → `user_profiles`, `professionals` → `appointments` → `consultation_conversations` → `consultation_messages`, `ai_conversations` → `ai_messages`, `community_posts` → `community_comments`.
6. **Bước 6 — Cutover có phê duyệt:**
   - Chỉ thực hiện trên PostgreSQL production sau khi kiểm thử E2E thành công và được phê duyệt; giữ MongoDB Atlas ở chế độ read-only backup tối thiểu 30 ngày.

---

## 2. Chiến Lược Ánh Xạ ID (`ObjectId` → `UUID v5` Tất Định)

- Dùng **UUID v5 tất định** (`uuid.uuid5(MINDTRACE_MIGRATION_NAMESPACE, f"{collection}:{mongo_id}")`) cho mọi bản ghi MongoDB ObjectId:
  - **Ưu điểm:** Chạy lại migration nhiều lần luôn cho ra **cùng một UUID** (idempotent 100%), bảo toàn mọi khóa ngoại (`user_id`, `professional_id`, `appointment_id`, `conversation_id`, `post_id`) mà không cần lưu bảng map tạm bên ngoài!
  - Đồng thời lưu `legacy_mongo_id` (indexed) trên các bảng thực thể chính để dễ truy vết & đối soát.
  - Ngoại lệ: `professionals.id` dạng chuỗi sẵn có (`pro_...`) được giữ nguyên hoặc ánh xạ nhất quán giữa `professionals`, `appointments`, và `consultation_conversations`.

---

## 3. Thứ Tự Migrate Theo Khóa Ngoại (MongoDB Collection → PostgreSQL Table)

| Thứ tự | Collection MongoDB nguồn | Bảng PostgreSQL đích | Xử lý đặc biệt |
| --- | --- | --- | --- |
| 1 | `users` | `users` + `user_profiles` | Giữ nguyên `hashed_password` (bcrypt), chuẩn hóa `email.strip().lower()`, tính `email_blind_index`, bảo toàn `role`, `is_vip`, `vip_status`, `vip_expires_at` |
| 2 | `professionals` | `professionals` | Bảo toàn `user_id`, `is_verified`, `available_slots`, `specializations` (JSONB) |
| 3 | `appointments` | `appointments` | Khớp `user_id` & `professional_id`; giữ nguyên `scheduled_time`, `status`, `notes`, `created_at` (UTC) |
| 4 | `consultation_conversations` | `consultation_conversations` + `consultation_conversation_appointments` | Hợp nhất nếu có trùng `(user_id, professional_id)`; bảo toàn toàn bộ `appointment_ids` |
| 5 | `consultation_messages` | `consultation_messages` | Khớp `conversation_id`, `sender_id`, `is_read`, `created_at` |
| 6 | `friendships` | `friendships` | Tính `pair_key = min(u1,u2):max(u1,u2)` để chống trùng |
| 7 | `direct_messages` | `direct_messages` | Khớp `sender_id`, `receiver_id`, `pair_key`, `created_at` |
| 8 | `ai_conversations` | `ai_conversations` | Khớp `user_id`, `title`, `message_count`, timestamps |
| 9 | `ai_messages` | `ai_messages` | Khớp `conversation_id`, `user_id`, mã hóa `content` bằng Fernet (`enc:v1:`) nếu bật `FIELD_ENCRYPTION_KEY` |
| 10 | `screening_results` | `screening_results` | Bảo toàn đầy đủ DASS-21 (`raw_score`, `converted_score`, `answers`) & legacy PHQ/GAD |
| 11 | `emotion_checkins` | `emotion_checkins` | Backfill `local_day` theo `Asia/Ho_Chi_Minh` (`tz_source='backfilled_default'`) |
| 12 | `ai_analyses` | `ai_analyses` | Bảo toàn `sentiment`, `emotions`, `topics`, `stress_signals`, `summary` |
| 13 | `journal_entries` | `journal_entries` | Mã hóa `content` bằng Fernet (`enc:v1:`) khi bật `FIELD_ENCRYPTION_KEY` |
| 14 | `community_posts`, `community_comments`, `community_reports` | `community_posts`, `community_comments`, `community_reports` | Giữ nguyên metadata/URL/`public_id` Cloudinary và `moderation_status` |
| 15 | `notifications` | `notifications` | Khớp `user_id`, `is_read`, `link`, `created_at` |
| 16 | `vip_orders` | `vip_orders` | Bảo toàn `order_code`, `amount`, `status`, `paid_at` |
| 17 | `tarot_readings`, `numerology_records` | `tarot_readings`, `numerology_records` | Bảo toàn lịch sử đầy đủ |
| 18 | `audit_logs` | `audit_logs` | Bảo toàn lịch sử kiểm toán Admin (không sửa đổi) |

---

## 4. Mẫu Báo Cáo Migration Bắt Buộc

Mỗi lần chạy `--dry-run` hoặc `--apply`, script sẽ xuất báo cáo JSON/Markdown (đã khử mọi thông tin nhạy cảm):
- `collection_source` → `pg_table_target`
- `records_read`, `records_written`, `records_skipped`, `records_failed`
- `sanitized_errors` (chỉ mã lỗi & số lượng, không chứa PII/chat/password)
- `integrity_checks`: kiểm tra FK orphans = `0`, số phòng chat 1-1 duy nhất khớp 100%, số tin nhắn khớp 100%.

## 5. Kế Hoạch Rollback

- Nếu phát hiện sai lệch trong quá trình kiểm thử trên PostgreSQL:
  1. Giữ nguyên `DATABASE_BACKEND=mongodb` (hoặc cấu hình cũ) trên production — MongoDB Atlas hoàn toàn không bị thay đổi.
  2. Chạy `alembic downgrade base` hoặc xóa PostgreSQL test database để chạy lại từ đầu sau khi sửa lỗi.
