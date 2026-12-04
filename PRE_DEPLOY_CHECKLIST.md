# Mind Trace AI — Pre-Deploy Checklist (<100 Real Users MVP)

## 1. Security, Secrets & Access Control
- [ ] Verify `.env` and `.env.local` are gitignored and contain zero leaked keys in git history.
- [ ] Generate fresh production-only `SECRET_KEY`, `FIELD_ENCRYPTION_KEY`, `BLIND_INDEX_KEY`, `ANALYTICS_SECRET`, `CURSOR_SIGNING_KEY`.
- [ ] Set `BACKEND_CORS_ORIGINS` strictly to production HTTPS frontend domain(s) (no wildcard `*` with `allow_credentials=True`).
- [ ] Enable Cloudflare **Full (Strict)** SSL/TLS + Always Use HTTPS + HSTS.
- [ ] Confirm built-in FastAPI rate limiting (`180 req/min` general, `25 req/min` on `/auth/login`, `/auth/register`, `/ai/chat`) and add Cloudflare WAF rate-limiting rule at the edge.

## 2. Database & Backup (Neon Singapore `aws-ap-southeast-1`)
- [ ] Confirm `DATABASE_URL` uses Neon Singapore **pooled** endpoint (`ap-southeast-1`, `sslmode=require`).
- [ ] Run `alembic upgrade head` and confirm revision is `0005_repurpose_professional`.
- [ ] Take a pre-launch Neon branch snapshot (`neon snapshots create`) and verify restore procedure on a test branch.
- [ ] Confirm `SKIP_STARTUP_DDL=true` in production container env.

## 3. MVP Payment & Feature Guardrails
- [ ] Confirm `PAYMENTS_ENABLED=false` and `PAYMENT_SIMULATION_ENABLED=false` in production backend env.
- [ ] Verify `POST /api/v1/vip/orders` returns `503` and `POST /api/v1/vip/simulate-payment` returns `403`.
- [ ] Verify `/vip` UI displays the "Thanh toán VIP đang tạm ngưng (MVP)" notice and does not expose active checkout/transfer buttons.
- [ ] Verify no user can self-grant VIP or paid chat privileges without valid payment.

## 4. Privacy & Mental Health Safety
- [ ] Verify `PUBLIC_CACHEABLE_COLLECTIONS` in `pg_store.py` contains **only** `{"professionals"}` (zero shared caching of health data, journals, DASS-21, AI chat, or private messages).
- [ ] Verify `PROFESSIONAL` role cannot access any client's DASS-21, journals, AI analysis, Gemini chat, or Adaptive Wellness Plan.
- [ ] Verify high DASS-21 scores route strictly to `/support-centers` ("Tìm cơ sở hỗ trợ tâm lý"), never to `/experts` (Tarot & Numerology).
- [ ] Verify unapproved or hidden Reader profiles never appear in `GET /api/v1/professionals`.

## 5. Observability, Health & Rollback
- [ ] Verify `GET /health` returns `200 OK` and `GET /ready` returns `200 OK` (`database: connected`).
- [ ] Configure uptime monitor (Cloudflare Health Checks / UptimeRobot) on `GET /ready` every 5 minutes.
- [ ] Configure structured error monitoring (Sentry DSN or container log aggregation) for FastAPI 5xx alerts.
- [ ] Verify rollback image tag and Neon pre-deploy snapshot before opening access to real users.
