# POSTGRESQL_SCHEMA_PLAN.md — Thiết Kế Cơ Sở Dữ Liệu PostgreSQL Hợp Nhất

> **Nền tảng:** PostgreSQL 16+ (Chính) · SQLAlchemy 2.0 · Alembic Migrations (`backend/alembic/`).
> **Quy ước ID:** `String(36)` chứa UUID v4 chuẩn (tương thích cả PostgreSQL và SQLite unit test; lưu thêm `legacy_mongo_id VARCHAR(36)` có index trên các bảng chính để đối soát migration an toàn).
> **Quy ước thời gian:** `DateTime(timezone=True)` lưu UTC (`TIMESTAMPTZ` trên PostgreSQL).
> **Quy ước JSON:** Dùng kiểu tương thích `JSON` (`JSONB` trên PostgreSQL qua `JSON().with_variant(JSONB(), "postgresql")`, tự fallback `JSON` khi chạy unit test SQLite).
> **Cloudinary:** Chỉ lưu metadata (`url`, `public_id`, `delivery_type`, `width`, `height`, `bytes`, `format`) dạng JSONB trong PostgreSQL — **không lưu binary ảnh vào DB**.

---

## 1. Bản Đồ 20 Nhóm Nghiệp Vụ → Bảng PostgreSQL

| # | Nhóm nghiệp vụ | Bảng PostgreSQL | Nguồn |
| --- | --- | --- | --- |
| 1 | Identity & Authentication | `users`, `refresh_tokens`, `identity_vault` | A + B |
| 2 | User Profile | `user_profiles` | A + B |
| 3 | Roles & Permissions | `users.role` (`USER`, `PROFESSIONAL`, `MODERATOR`, `ADMIN`, `ANALYST`) + `CHECK` constraint | A + B |
| 4 | Professional Profiles | `professionals`, `professional_verifications`, `professional_client_notes` | A + B |
| 5 | Appointment & Availability | `appointments` (+ `professionals.available_slots`) | A + B |
| 6 | Consultation Chat (1-1) | `consultation_conversations`, `consultation_conversation_appointments`, `consultation_messages` | A (mới trên PG) |
| 7 | Social Messenger | `friendships`, `direct_messages` | A (mới trên PG) |
| 8 | AI Conversations & Messages | `ai_conversations`, `ai_messages`, `ai_chat_usage`, `ai_gateway_audit` | A + B |
| 9 | DASS-21 & Screening | `screening_results`, `incomplete_screenings`, `research_samples` | A + B |
| 10 | Emotion Check-ins | `emotion_checkins` (có `local_day`, `tz_name`, `stress_level`) | A + B |
| 11 | AI Emotion Analyses | `ai_analyses` | A + B |
| 12 | Journals | `journal_entries` (`content` mã hóa Fernet `enc:v1:`) | A + B |
| 13 | Community Posts & Comments | `community_posts`, `community_comments`, `community_reactions` | A + B |
| 14 | Community Moderation & Reports | `community_reports` + cột duyệt trên `community_posts` (`moderation_status`, `moderated_by`, `moderated_at`, `rejected_reason`, `is_hidden`) | A + B |
| 15 | Notifications | `notifications`, `device_tokens` | A + B |
| 16 | VIP Accounts & Orders | `vip_orders` + cột VIP trên `users` (`is_vip`, `vip_status`, `vip_expires_at`) | A (mới trên PG) |
| 17 | Tarot Readings | `tarot_readings`, `tarot_daily_usage` | A + B |
| 18 | Numerology Records | `numerology_records` | A + B |
| 19 | Audit Logs | `audit_logs`, `idempotency_keys` | A + B |
| 20 | User Consent & Privacy | `user_consents`, `expert_consents`, `analytics_user_snapshots` | B |

---

## 2. Chi Tiết Quan Hệ, Ràng Buộc & Indexes Trọng Yếu

### 2.1. Identity, Profile & VIP
- **`users`**:
  - `id VARCHAR(36) PK`, `email VARCHAR(255) UNIQUE NOT NULL`, `email_blind_index VARCHAR(64) UNIQUE`, `full_name VARCHAR(255) NOT NULL`, `hashed_password VARCHAR(255) NOT NULL`, `role VARCHAR(20) NOT NULL DEFAULT 'USER'`, `is_active BOOLEAN DEFAULT true`, `is_verified BOOLEAN DEFAULT false`, `is_vip BOOLEAN DEFAULT false`, `vip_status VARCHAR(20) DEFAULT 'free'`, `vip_expires_at TIMESTAMPTZ`, `avatar_url VARCHAR(500)`, `legacy_mongo_id VARCHAR(36) UNIQUE`, `created_at TIMESTAMPTZ`, `updated_at TIMESTAMPTZ`.
  - **Index:** `ix_users_email`, `ix_users_role_active`, `ix_users_legacy_mongo_id`.
- **`user_profiles`**:
  - `id PK`, `user_id FK(users.id) UNIQUE ON DELETE CASCADE`, `phone`, `date_of_birth`, `age`, `address`, `gender`, `bio`, `avatar_url`, `consent_health_data`, `consent_anonymized_analytics`, `created_at`, `updated_at`.
- **`vip_orders`**:
  - `id PK`, `order_code VARCHAR(64) UNIQUE NOT NULL`, `user_id FK(users.id) ON DELETE CASCADE`, `plan_code`, `plan_name`, `amount INTEGER`, `currency VARCHAR(10) DEFAULT 'VND'`, `status VARCHAR(30)`, `payment_mode VARCHAR(30)`, `is_demo_price BOOLEAN`, `paid_at TIMESTAMPTZ`, `created_at TIMESTAMPTZ`.

### 2.2. Professional, Appointments & Consultation Chat (Chống Trùng Phòng)
- **`professionals`**:
  - `id VARCHAR(64) PK` (hỗ trợ cả ID `pro_...` cũ và UUID), `user_id FK(users.id) UNIQUE ON DELETE SET NULL`, `full_name`, `title`, `specialty`, `hospital`, `bio`, `hourly_rate`, `consultation_fee INTEGER`, `specializations JSONB`, `available_slots JSONB`, `experience_years`, `rating`, `reviews_count`, `avatar_url`, `is_verified BOOLEAN DEFAULT false`, `is_demonstration_data BOOLEAN DEFAULT false`, `created_at`, `updated_at`.
- **`appointments`**:
  - `id PK`, `user_id FK(users.id) ON DELETE CASCADE`, `professional_id FK(professionals.id) ON DELETE CASCADE`, `scheduled_time VARCHAR(100) NOT NULL`, `scheduled_at TIMESTAMPTZ`, `format VARCHAR(50)`, `status VARCHAR(30)` (`pending`, `confirmed`, `completed`, `cancelled`, `rejected`), `notes TEXT`, `is_demonstration_data BOOLEAN`, `created_at`, `updated_at`.
  - **Index:** `ix_appointments_user_status`, `ix_appointments_pro_status`, `ix_appointments_pro_time`.
- **`consultation_conversations`**:
  - `id PK`, `user_id FK(users.id) ON DELETE CASCADE`, `professional_id FK(professionals.id) ON DELETE CASCADE`, `last_message_at TIMESTAMPTZ`, `created_at`, `updated_at`.
  - **Ràng buộc chống trùng tuyệt đối:** `UNIQUE (user_id, professional_id)` (`uq_consultation_conv_user_pro`).
- **`consultation_conversation_appointments`**:
  - `conversation_id FK(consultation_conversations.id) ON DELETE CASCADE`, `appointment_id FK(appointments.id) ON DELETE CASCADE`, `PRIMARY KEY (conversation_id, appointment_id)`.
- **`consultation_messages`**:
  - `id PK`, `conversation_id FK(consultation_conversations.id) ON DELETE CASCADE`, `sender_id FK(users.id) ON DELETE CASCADE`, `sender_role VARCHAR(20)`, `sender_name VARCHAR(255)`, `content TEXT NOT NULL`, `is_read BOOLEAN DEFAULT false`, `read_at TIMESTAMPTZ`, `created_at TIMESTAMPTZ`.
  - **Index:** `ix_consult_msgs_conv_created (conversation_id, created_at)`.

### 2.3. Social Messenger (User ↔ User)
- **`friendships`**:
  - `id PK`, `requester_id FK(users.id) ON DELETE CASCADE`, `addressee_id FK(users.id) ON DELETE CASCADE`, `pair_key VARCHAR(80) UNIQUE NOT NULL` (sắp xếp `min(u1,u2):max(u1,u2)` để chống trùng chiều ngược!), `status VARCHAR(20)` (`pending`, `accepted`, `rejected`, `blocked`), `created_at`, `updated_at`.
- **`direct_messages`**:
  - `id PK`, `pair_key VARCHAR(80) NOT NULL`, `sender_id FK(users.id) ON DELETE CASCADE`, `receiver_id FK(users.id) ON DELETE CASCADE`, `content TEXT NOT NULL`, `is_read BOOLEAN DEFAULT false`, `created_at TIMESTAMPTZ`.
  - **Index:** `ix_dm_pair_created (pair_key, created_at)`.

### 2.4. AI Companion (Cách Ly Hoàn Toàn Với Consultation Chat)
- **`ai_conversations`**: `id PK`, `user_id FK(users.id) ON DELETE CASCADE`, `title VARCHAR(255)`, `message_count INTEGER DEFAULT 0`, `created_at`, `updated_at`.
- **`ai_messages`**: `id PK`, `conversation_id FK(ai_conversations.id) ON DELETE CASCADE`, `user_id FK(users.id) ON DELETE CASCADE`, `role VARCHAR(20)` (`user`, `assistant`), `content TEXT NOT NULL` (hỗ trợ Fernet `enc:v1:`), `is_crisis_signal BOOLEAN DEFAULT false`, `model VARCHAR(64)`, `created_at TIMESTAMPTZ`.
- **`ai_chat_usage`**: `id PK`, `user_id FK(users.id) ON DELETE CASCADE`, `created_at TIMESTAMPTZ` (phục vụ rate limit theo cửa sổ thời gian, không lưu nội dung tin nhắn).

### 2.5. DASS-21, Screening, Wellness & Community
- **`screening_results`**: lưu đầy đủ `questionnaire_code`, `questionnaire_version`, `scoring_version`, `recall_period`, `completion_status`, `score`, `max_score`, `raw_score`, `converted_score`, `phq2_score`, `gad2_score`, `phq4_score`, `safety_answer`, `severity_level`, `severity_label_vi`, `interpretation_vi`, `recommendations_json`, `answers_json`, `is_crisis_signal`, `is_draft_instrument`, `session_id`, `created_at`.
- **`community_posts`**: bổ sung `moderation_status VARCHAR(20) DEFAULT 'PENDING'` (`PENDING`, `APPROVED`, `REJECTED`), `images_json JSONB`, `is_hidden BOOLEAN DEFAULT false`, `moderated_by VARCHAR(36)`, `moderated_at TIMESTAMPTZ`, `rejected_reason TEXT`.
- **`audit_logs`**: `id PK`, `admin_id`, `admin_email`, `user_id`, `action`, `target_type`, `target_id`, `reason`, `metadata_json JSONB`, `ip_address`, `created_at TIMESTAMPTZ`.

---

## 3. Khác Biệt PostgreSQL vs SQLite Cần Xử Lý Rõ

| Điểm khác biệt | Cách xử lý chuẩn hóa trong SQLAlchemy 2.0 + Alembic |
| --- | --- |
| **UUID** | Dùng `String(36)` nhất quán (hoặc `UUID(as_uuid=False)` trên PG) để tương thích 100% giữa PostgreSQL và SQLite unit test. |
| **JSON vs JSONB** | Tạo helper `JSONBCompat = JSON().with_variant(JSONB(), "postgresql")` trong `app/models/base.py`. |
| **Datetime / Timezone** | Luôn dùng `DateTime(timezone=True)` + `datetime.now(timezone.utc)`; chuẩn hóa naive datetime về UTC trước khi serialize ISO-8601. |
| **Unique Constraints** | Khai báo tường minh `UniqueConstraint(...)` với tên cố định (`uq_...`) trong `__table_args__`. |
| **Transactions & Concurrent Writes** | Dùng `Session` / `AsyncSession` per-request với commit/rollback rõ ràng; dùng `INSERT ... ON CONFLICT DO UPDATE` (PostgreSQL) cho quota `tarot_daily_usage` và `consultation_conversations` upsert. |
| **Migrations** | Chỉ chạy `alembic upgrade head` cho production/staging; **không** dùng `Base.metadata.create_all()` ở production. |
