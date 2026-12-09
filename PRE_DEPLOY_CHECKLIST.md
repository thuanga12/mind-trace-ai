# PRE_DEPLOY_CHECKLIST.md — Platform & Professional Chat Upgrade

## 1. Database Migration (Required Before Live Traffic)
- [ ] Create Neon backup / branch snapshot of `mind-trace-sg`.
- [ ] Run Alembic migration `0006_platform_chat_upgrade` on staging branch first, then on production Neon after approval:
  ```powershell
  cd backend
  .\.venv\Scripts\python.exe -m alembic upgrade head
  ```
- [ ] Verify existing tables (`users`, `journal_entries`, `consultation_messages`, `professionals`, `appointments`) row counts are unchanged.

## 2. Backend (Render Free — `mind-trace-ai-api-us`)
- [x] `pytest` 7/7 passed (`test_platform_chat_upgrade.py`, `test_repurpose_professional.py`, `test_adaptive_wellness_plan.py`).
- [x] Zero secrets committed to Git.
- [x] `PAYMENTS_ENABLED=false` & `PAYMENT_SIMULATION_ENABLED=false` preserved.
- [ ] Confirm `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` are set on Render for authenticated chat images, article covers, and reader documents.
- [ ] Push branch `integration/postgresql-merge` to GitHub so Render auto-deploys.

## 3. Frontend (Cloudflare Workers Free — `https://app.mindtrace-ai.workers.dev`)
- [x] `pnpm exec tsc --noEmit` — 0 errors.
- [x] `pnpm run build` — production build clean.
- [x] Calm Wellness Light/Dark Mode & mobile responsive preserved.
- [ ] Deploy updated Frontend to Cloudflare Workers Free after Render is live:
  ```powershell
  cd frontend
  $env:NEXT_PUBLIC_API_URL = "https://mind-trace-ai-api-us.onrender.com"
  npx @vinext/cloudflare deploy
  ```
