# READER_APPLICATION_FLOW.md — User Application & Admin Approval

## Lifecycle
`DRAFT` → `PENDING` → (`APPROVED` | `NEEDS_CHANGES` | `REJECTED`)
- `NEEDS_CHANGES` and `REJECTED` applications can be edited and resubmitted (`→ PENDING`).
- Duplicate `PENDING` applications by the same user are blocked with HTTP `409 Conflict`.

## Security & Role Promotion
- Only `ADMIN` can call `POST /api/v1/admin/reader-applications/{id}/review` (`USER` receives `403`).
- On `APPROVE`:
  - `users.role` is promoted to `PROFESSIONAL` and `users.is_verified = True`.
  - `professionals` profile is upserted with `moderation_status = 'approved'`.
  - **All existing USER data** (journals, DASS-21 screenings, AI chats, bookmarks, appointments) remains 100% preserved.
- Anti-medical-claim validation (`validate_no_medical_claims`) is enforced on draft save and submit.
- Verification documents use Cloudinary `type="authenticated"` (private) and require owner or `ADMIN` authorization via `GET /api/v1/reader-applications/documents/{doc_id}/url`.
