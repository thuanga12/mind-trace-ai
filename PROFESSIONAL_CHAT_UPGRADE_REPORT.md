# PROFESSIONAL_CHAT_UPGRADE_REPORT.md — Unified Professional Chat

Extends the existing `consultation_conversations` / `consultation_messages` architecture and shared `ConsultationChatView.tsx` (used by both `/chat` and `/professional/chat`) without creating a second chat system.

## Message Types Supported
- `TEXT` — Plain text messages with emoji picker and optimistic delivery status.
- `IMAGE` — Up to 5 authenticated Cloudinary images per message (JPG/PNG/WebP ≤ 5 MB, EXIF stripped, WebP re-encoded, zero base64 in DB, thumbnail + fullscreen lightbox, orphan cleanup).
- `TAROT_SPREAD` — Interactive 78-card Rider-Waite-Smith spreads (1/3/5/Custom), server CSPRNG draw, immutable once revealed, Reader interpretation notes.
- `NUMEROLOGY_REPORT` — Consent-gated Pythagorean Numerology report card with 5 core numbers + privacy delete.
- `SYSTEM_EVENT` — System status notices.

## Interactions & Sync
- **Heart Reactions (❤️)**: Idempotent `POST/DELETE /api/v1/consultation-chat/messages/{id}/reactions` with unique constraint `(message_id, user_id, reaction_type)`. Hover button on desktop, always-tappable on mobile.
- **Read Receipts**: Explicit `POST /api/v1/consultation-chat/rooms/{id}/read` backed by `conversation_read_receipts` cursor + batch update. Driven by `IntersectionObserver` ONLY when `document.visibilityState === "visible"` (background tabs never mark messages seen).
- **Optimistic UI**: `SENDING` (spinner) → `SENT` (`✓`) → `SEEN` (`✓✓ Đã xem`) or `FAILED` (with Retry button).
- **Realtime Sync**: Visibility-guarded 6s polling with `inFlight` lock (fits Render Free + Cloudflare Workers Free cleanly without WebSocket disconnects on free-tier sleep).
