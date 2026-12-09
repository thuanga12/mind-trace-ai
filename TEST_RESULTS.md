# TEST_RESULTS.md — Verified Automated Test Results

All tests below were executed directly in this workspace on `2026-12-09`.

## 1. Backend Pytest Suite (`7 passed in 25.79s`)
Command:
```powershell
cd backend; .\.venv\Scripts\python.exe -m pytest tests/test_platform_chat_upgrade.py tests/test_repurpose_professional.py tests/test_adaptive_wellness_plan.py -v
```

| Test Case | Status | Verified Coverage |
|---|---|---|
| `test_tarot_78_deck_completeness` | **PASSED** | 78 total cards, 22 Major, 56 Minor, 14/suit, unique codes, image keys, meanings, 5-card CSPRNG draw with zero duplicates |
| `test_numerology_engine_rules_and_vietnamese` | **PASSED** | Vietnamese diacritics (`Nguyễn Minh Thuận`, `Đặng Thị Ánh Tuyết`), Master numbers `11/22/33`, Life Path, Expression, Soul Urge, Personality, Personal Year, Birth Chart, invalid date rejection |
| `test_news_cms_visibility_xss_and_bookmarks` | **PASSED** | XSS `<script>`/`onerror`/`javascript:` stripping, RBAC (`403` non-admin), DRAFT & future SCHEDULED hidden from public (`404`), past SCHEDULED & PUBLISHED visible, bookmarks, soft-delete |
| `test_reader_application_workflow_and_rbac` | **PASSED** | Draft → Submit (`PENDING`), duplicate pending blocked (`409`), USER self-approve blocked (`403`), `REQUEST_CHANGES` → Resubmit → `APPROVE` promotes USER → PROFESSIONAL while preserving existing USER journal |
| `test_professional_chat_full_upgrade` | **PASSED** | Outsider blocked (`403`), authenticated image upload & signed URL RBAC, rich message, idempotent Heart add/remove without deleting peer reaction, explicit Read Receipt (`SENT` → `SEEN`), 78-card in-chat Tarot immutable draw & interpretation, consent-gated Numerology & privacy delete |
| `test_full_tarot_numerology_workflow_and_isolation` | **PASSED** | Existing Tarot/Numerology Reader booking, chat, reports & user isolation regression |
| `test_adaptive_wellness_plan_all_safety_and_versioning_rules` | **PASSED** | Existing Adaptive Wellness Plan safety & versioning regression |

## 2. Frontend Verification
- **`pnpm exec tsc --noEmit`**: **PASSED (0 errors)**.
- **`pnpm run build`**: Verified production Next.js 14 build including all new routes (`/news`, `/news/[slug]`, `/admin/articles*`, `/become-reader`, `/reader/application*`, `/admin/reader-applications`).
