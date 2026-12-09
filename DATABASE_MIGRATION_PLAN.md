# DATABASE_MIGRATION_PLAN.md — Revision `0006_platform_chat_upgrade`

## 1. Revision Chain
`0001_unified_postgresql_schema` → `0002_pg_collection_extras` → `0003_adaptive_wellness_plan` → `0004_avatar_url_text` → `0005_repurpose_professional` → **`0006_platform_chat_upgrade`**

File: [0006_platform_and_chat_upgrade.py](file:///c:/Users/ADMIN/.gemini/antigravity/scratch/mind-trace-ai/backend/alembic/versions/0006_platform_and_chat_upgrade.py)

## 2. Additive Changes (Zero Data Loss)
- **Extended table** `consultation_messages`: adds `message_type` (`VARCHAR(32)`, default `'TEXT'`) and `metadata_json` (`JSON`, nullable). Existing rows remain 100% intact.
- **New tables (14)**:
  - News: `article_categories`, `articles`, `article_bookmarks`
  - Reader Applications: `reader_applications`, `reader_application_documents`, `reader_review_logs`
  - Tarot 78: `tarot_decks`, `tarot_cards`, `tarot_spreads`, `tarot_spread_cards`
  - In-chat Numerology: `chat_numerology_reports`
  - Chat Upgrades: `message_attachments`, `message_reactions`, `conversation_read_receipts`

## 3. Safe Rollout & Rollback Steps (Requires User Approval Before Production)
1. **Backup**: Create a Neon branch snapshot or `pg_dump` before running migration on live Neon.
2. **Staging Test**: Run `alembic upgrade head` against a Neon staging branch first.
3. **Production Apply** *(only after explicit approval)*:
   ```powershell
   cd backend
   .\.venv\Scripts\python.exe -m alembic upgrade head
   ```
4. **Rollback**: `alembic downgrade 0005_repurpose_professional` drops only the 14 newly added tables without touching any pre-existing user data.
