# CODEBASE_AUDIT.md — Mind Trace AI Platform & Professional Chat Upgrade

> Audited directly against workspace `C:\Users\ADMIN\.gemini\antigravity\scratch\mind-trace-ai` (branch `integration/postgresql-merge`) prior to implementing the 7 platform upgrade modules.

---

## 1. Repository & Architecture Summary

- **Frontend**: Next.js `14.2.35` (App Router, TypeScript, Tailwind CSS), deployed on Cloudflare Workers Free (`vinext`).
  - Layouts & Shells:
    - USER shell: `frontend/src/components/layout/AppShell.tsx`, `Sidebar.tsx`, `MobileNav.tsx`, `Navbar.tsx` (Calm Wellness Light/Dark/System theme via `ThemeContext`).
    - ADMIN shell: `frontend/src/components/admin/AdminSidebar.tsx`, `AdminLayout`.
    - PROFESSIONAL (Tarot/Numerology Reader) shell: `frontend/src/components/professional/*`.
  - API Client: `frontend/src/lib/api.ts` (`resolveApiUrl`, `fetchWithAuth`, `ColdStartNotice` slow-request hook) + `frontend/src/lib/adminApi.ts`.
  - Auth State: `frontend/src/features/auth/AuthContext.tsx` (optimistic hydration, deduplicated `/auth/me`, Bearer + `credentials: "include"`).
- **Backend**: FastAPI + SQLAlchemy 2.0 + Alembic on Python `3.11.9`, deployed on Render Free (`mind-trace-ai-api-us`, Oregon).
  - Database: Neon PostgreSQL 18 Singapore (`aws-ap-southeast-1`), 45 tables in `backend/app/models/pg/schema.py`, Alembic head `0005_repurpose_professional`.
  - Routers (`backend/app/api/v1/`): `auth`, `questionnaires`, `ai`, `journals`, `dashboard`, `community`, `professionals`, `tarot`, `numerology`, `profile`, `vip`, `notifications`, `admin`, `professional`, `consultation_chat`, `social_messenger`, `consents`, `wellness`.
  - Services (`backend/app/services/`): `ai_service`, `audit_service`, `crisis_detector`, `crisis_service`, `image_service` (Cloudinary), `questionnaire_registry`, `screening_service`, `wellness_*`.

---

## 2. Existing Capabilities & Reuse Analysis

| Module | Current State | Reusable Assets | Gaps to Implement |
|---|---|---|---|
| **News / Articles** | Not yet implemented (`/knowledge` is static mock data only; `/community` is user posts) | `image_service.py` (Cloudinary cover upload), `audit_service.py`, `AdminSidebar.tsx`, `Sidebar.tsx`, `MobileNav.tsx` | DB tables (`articles`, `article_categories`, `article_bookmarks`), server HTML sanitizer, CRUD + DRAFT/SCHEDULED/PUBLISHED/soft-delete APIs, `/news`, `/news/[slug]`, `/admin/articles*` |
| **Reader Application** | `professionals` + `professional_verifications` exist, but USER has no self-service application flow | `professionals` table, `provider_policy.py` anti-medical-claim validator, `notifications.py` | DB tables (`reader_applications`, `reader_application_documents`, `reader_review_logs`), protected doc delivery, `/become-reader`, `/reader/application*`, `/admin/reader-applications`, atomic role promotion preserving USER data |
| **78-Card Tarot Engine** | `backend/app/api/v1/tarot.py` currently has only a partial subset of cards and no in-chat spread engine | `tarot_readings`, `tarot_daily_usage`, existing `/tarot` & `/tarot/daily` endpoints | Complete 78-card Rider-Waite-Smith deck (22 Major + 56 Minor, 14/suit), `tarot_decks`/`tarot_cards`/`tarot_spreads`/`tarot_spread_cards` tables, backend CSPRNG spread engine (`secrets`), in-chat Reader/User interactive spread |
| **Numerology Engine** | `backend/app/api/v1/numerology.py` has basic calculation + profiles | `NUMEROLOGY_PROFILES`, `BIRTH_DAY_MEANINGS`, `PERSONAL_YEAR_MEANINGS`, `numerology_records` | Pure deterministic Pythagorean engine module (`numerology_engine.py`) with Life Path, Expression/Destiny, Soul Urge, Personality, Personal Year, Birth Date Chart, Master numbers `11/22/33`, explicit Vietnamese diacritics mapping, explicit consent & privacy delete in chat |
| **Professional Chat** | Unified `consultation_conversations` + `consultation_messages` + `ConsultationChatView.tsx` (shared by `/chat` & `/professional/chat`) | Existing conversation uniqueness (`user_id`, `professional_id`), membership checks, 6s visibility-guarded polling, batch preloading | Extend existing messages with `message_type` (`TEXT`, `IMAGE`, `TAROT_SPREAD`, `NUMEROLOGY_REPORT`, `SYSTEM_EVENT`), `metadata_json`, `message_attachments` (authenticated Cloudinary delivery), `message_reactions` (idempotent ❤️), `conversation_read_receipts` (IntersectionObserver + active-tab ack), optimistic `SENDING`/`SENT`/`SEEN`/`FAILED` UI |

---

## 3. Performance, Pooling & Migration Risk Audit

- **Rooms / Messages Pending**: Previously fixed (SQL reduced `34 → 9` cold / `28 → 7` warm; `inFlight` + `visibilityState` polling guard in `ConsultationChatView.tsx`). New chat features MUST preserve batch loading (zero per-message N+1 queries for attachments, reactions, or read cursors).
- **Neon Connection Pooling**: `pool_size=5`, `max_overflow=5`, `pool_pre_ping=True`, `pool_recycle=240`, TCP keepalives + `connect_timeout=10`. Keep unchanged.
- **Migration Risk**: Alembic chain is linear `0001 → 0002 → 0003 → 0004 → 0005`. All new tables and nullable/defaulted columns will be added via a single additive, non-destructive revision `0006_platform_and_chat_upgrade.py` (zero drops, zero truncates, zero mutations of existing user rows).
- **Privacy & Security Constraints**:
  - Private chat images MUST NOT be stored as base64 in PostgreSQL or exposed via public unsigned Cloudinary presets; they will use `type="authenticated"` (or authenticated signed proxy endpoint verified against conversation membership).
  - Reader application documents MUST require owner or ADMIN authorization.
  - Tarot/Numerology in chat MUST NEVER read DASS-21, Journal, or AI Chat data without explicit user consent, and MUST include clear entertainment/self-reflection disclaimers.
