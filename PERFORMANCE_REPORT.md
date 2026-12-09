# PERFORMANCE_REPORT.md — Platform & Chat Upgrade Performance

## 1. Constant-Query Batch Timeline (Zero N+1)
`GET /api/v1/consultation-chat/rooms/{conversation_id}/timeline` loads up to 60 paginated messages + attachments + reactions + peer read cursor + pending Tarot spreads in **5 constant SQL queries** regardless of message count:
1. Paginated `consultation_messages` (`limit` + `before_id` cursor, indexed on `(conversation_id, created_at)`).
2. Batch `message_attachments WHERE message_id IN (...)`.
3. Batch `message_reactions WHERE message_id IN (...)`.
4. `conversation_read_receipts WHERE conversation_id = ...`.
5. Active `tarot_spreads WHERE conversation_id = ... AND status IN ('SHUFFLING', 'AWAITING_DRAW')`.

## 2. Bandwidth & Rendering Optimizations
- **Thumbnails**: Chat images render 480px signed WebP thumbnails (`loading="lazy"`) and load full-res only when opening the fullscreen lightbox.
- **No Base64 in DB**: All new chat images, article covers, and reader documents store only Cloudinary `public_id` + metadata in PostgreSQL.
- **Pagination**: News (`page`, `limit=9`) and Chat timeline (`limit=60`, `before_id`) never fetch unbounded history.
- **Visibility-Guarded Polling**: Polling pauses automatically when `document.visibilityState !== "visible"` and uses an `inFlight` lock to prevent duplicate overlapping requests.
- **Neon Pool**: Unchanged (`pool_size=5`, `max_overflow=5`, `pool_pre_ping=True`, `pool_recycle=240`).
