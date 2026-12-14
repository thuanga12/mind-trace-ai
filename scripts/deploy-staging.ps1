# Safe Staging Deployment Helper for Mind Trace AI (Cloudflare)
# Never deploys production, never commits .env, never runs destructive DB migrations.

$ErrorActionPreference = "Stop"

Write-Host "=== 1. Checking git hygiene (no tracked .env files) ===" -ForegroundColor Cyan
$trackedEnv = git ls-files | Select-String -Pattern "^\.env$|^backend/\.env$|^frontend/\.env\.local$"
if ($trackedEnv) {
    Write-Error "ABORTED: Real .env file is tracked in git: $trackedEnv"
    exit 1
}
Write-Host "OK: No real .env files tracked in git." -ForegroundColor Green

Write-Host "`n=== 2. Running Frontend TypeScript & Production Build ===" -ForegroundColor Cyan
Push-Location frontend
pnpm exec tsc --noEmit
if ($LASTEXITCODE -ne 0) { Pop-Location; exit 1 }
pnpm run build
if ($LASTEXITCODE -ne 0) { Pop-Location; exit 1 }
Pop-Location
Write-Host "OK: Frontend build passed." -ForegroundColor Green

Write-Host "`n=== 3. Checking Cloudflare Wrangler Authentication ===" -ForegroundColor Cyan
npx wrangler whoami
if ($LASTEXITCODE -ne 0) {
    Write-Host "Please run 'npx wrangler login' first, then re-run this script." -ForegroundColor Yellow
    exit 1
}

Write-Host "`n=== 4. Next Steps (Run Manually After Setting Secrets) ===" -ForegroundColor Cyan
Write-Host "Backend (Cloudflare Containers - requires Docker + Workers Paid plan):"
Write-Host "  cd cloudflare/backend-worker; npm install; npx wrangler deploy --env staging"
Write-Host "Frontend (Cloudflare Workers via vinext):"
Write-Host "  cd frontend; npx vinext deploy --env staging"
