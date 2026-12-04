# Mind Trace AI — Cloudflare & Azure Container Apps Deployment Plan (Phase 5)

**Target Scale**: < 100 real users (MVP)  
**Architecture**: Next.js 14 Frontend + FastAPI Docker Backend + Neon PostgreSQL 18 (Singapore `aws-ap-southeast-1`) + Gemini API + Cloudinary.

---

## 1. Next.js 14 on Cloudflare Workers — Compatibility Assessment

Per current Cloudflare documentation, deploying Next.js on Cloudflare Workers uses the **`@opennextjs/cloudflare`** adapter (the legacy `@cloudflare/next-on-pages` is deprecated).

### Compatibility Notes for Mind Trace AI (`next@14.2.35`)
- **What works cleanly**: All 49 routes in Mind Trace AI are static/client-rendered App Router pages (`○` / `●`), with zero Node-only API routes inside `frontend/src/app/api` (all backend APIs live in FastAPI!).
- **Recommended Option A (Lowest Risk, Zero Next.js Upgrade Required)**:
  - Host the Next.js 14 frontend on **Cloudflare Workers via `@opennextjs/cloudflare`** (or **Cloudflare Pages** static/OpenNext build) with `NEXT_PUBLIC_API_URL=https://api.<your-domain>` pointing directly to the FastAPI HTTPS origin (proxied through Cloudflare DNS + WAF + HTTPS).
  - Keep `next@14.2.35` pinned — do **not** upgrade to Next.js 15/16 before launch to avoid breaking React 18 / App Router behavior.
- **Recommended Option B (Fastest Zero-Friction Alternative)**:
  - If `@opennextjs/cloudflare` hits any edge-runtime bundling quirk with `next/font` or `next@14.2.35`, deploy Next.js 14 on **Vercel Hobby/Pro** behind Cloudflare DNS, keeping Cloudflare for DNS, SSL/TLS, WAF, and Rate Limiting.

---

## 2. FastAPI Backend in Docker (Cloudflare First → Azure Container Apps Ready)

FastAPI + SQLAlchemy 2.0 + `psycopg` + `google-genai` requires a standard Linux Python 3.11 runtime (do **not** port FastAPI to Cloudflare Workers Python/Pyodide, which breaks `psycopg` C-extensions and increases latency/errors).

- **Production Container**: [backend/Dockerfile](file:///c:/Users/ADMIN/.gemini/antigravity/scratch/mind-trace-ai/backend/Dockerfile)
  - Multi-stage `python:3.11-slim` image, non-root `appuser`.
  - `SKIP_STARTUP_DDL=true` (schema managed exclusively via `alembic upgrade head` in release step).
  - `PAYMENTS_ENABLED=false` and `PAYMENT_SIMULATION_ENABLED=false` by default for MVP.
  - `--workers 2 --proxy-headers --forwarded-allow-ips "*"` (honors `X-Forwarded-For` / `CF-Connecting-IP`).
- **Probes**:
  - **Liveness**: `GET /health` (0 SQL queries, <5 ms).
  - **Readiness**: `GET /ready` (verifies live `SELECT 1` against Neon Singapore PostgreSQL; returns `503` if DB is unreachable).
- **Hosting Path**:
  1. **Phase A (Cloudflare + Docker Host / VPS in Singapore)**: Run the Docker container on a Singapore VPS/host exposed via **Cloudflare Tunnel (`cloudflared`)** — zero open inbound ports, automatic Cloudflare HTTPS + DDoS protection, ~1–5 ms to Neon Singapore!
  2. **Phase B (Azure Container Apps — Southeast Asia / Singapore region)**: Push the exact same Docker image to Azure Container Registry (`az acr build`) and deploy to **Azure Container Apps (`southeastasia`)** with `minReplicas: 1` (zero cold starts), `maxReplicas: 3`, HTTP readiness probe `/ready`, and Key Vault secrets!

---

## 3. Environment Variables & Secrets Management

**NEVER commit `.env` or `.env.local` to GitHub.** Store secrets in Cloudflare Workers Secrets / Azure Container Apps Secrets (or Azure Key Vault).

### Backend Required Secrets & Env Vars
| Variable | Purpose | Notes |
|---|---|---|
| `DATABASE_BACKEND` | `postgresql` | Disables MongoDB completely |
| `DATABASE_URL` | Neon Singapore pooled `postgresql://...` | Region `aws-ap-southeast-1`, `sslmode=require` |
| `SECRET_KEY` | JWT signing key (min 48 random bytes) | Unique per environment |
| `FIELD_ENCRYPTION_KEY` | Fernet key for journals & AI chat | Never rotate without re-encryption plan |
| `BLIND_INDEX_KEY` | HMAC key for email blind index | Unique per environment |
| `GEMINI_API_KEYS` | Comma-separated Gemini API keys | Server-side only |
| `AI_PROVIDER` | `gemini` | `GEMINI_ENABLED=true`, `GEMINI_D04_APPROVED=true` |
| `CLOUDINARY_CLOUD_NAME` / `API_KEY` / `API_SECRET` | Media uploads | Server-side only |
| `BACKEND_CORS_ORIGINS` | JSON array of exact HTTPS origins | e.g. `["https://app.mindtrace.vn"]` (never `*` with credentials) |
| `PAYMENTS_ENABLED` | `false` | Keeps unfinished VIP/bank payments locked |
| `PAYMENT_SIMULATION_ENABLED` | `false` | Prevents self-granting VIP |
| `SKIP_STARTUP_DDL` | `true` | Migrations run via `alembic upgrade head` |

### Frontend Required Env Vars
| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_API_URL` | `https://api.<your-domain>` (HTTPS backend URL) |

---

## 4. Database Backup, Staging & Rollback Plan

1. **Neon PostgreSQL Backups & Branching**:
   - Neon retains point-in-time restore (PITR) history automatically (`history_retention_seconds = 21600` on Free tier; upgrade to Launch for 7–30 days PITR before scaling).
   - Before every schema migration: create a Neon snapshot/branch (`neon branches create --name backup-pre-release-YYYYMMDD`) and run a logical `pg_dump` to encrypted offline storage.
2. **Staging Workflow**:
   - Use Neon branch `staging` (`neon checkout staging --create`) + staging container + staging frontend URL (`staging.<your-domain>`).
   - Run `alembic upgrade head` and smoke tests on staging before promoting to `production`.
3. **Rollback Plan**:
   - **Frontend**: Instant 1-click rollback to previous Cloudflare Workers/Pages deployment version.
   - **Backend**: Re-point container tag to previous immutable Docker image digest (`vX.Y.Z`).
   - **Database**: Only deploy backward-compatible additive migrations; if an emergency data rollback is needed, restore from Neon PITR / pre-release branch snapshot.
