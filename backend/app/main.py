from collections import defaultdict, deque
from contextlib import asynccontextmanager
import time
from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
import logging
from sqlalchemy import text

from app.core.config import settings
from app.core.database import engine, Base, SessionLocal
from app.core.deps import is_pg_backend
from app.core.mongodb import MongoDBManager
from app.models import *  # import all models to register metadata
from app.models.pg import PGBase  # register unified PostgreSQL metadata

from app.api.v1.auth import router as auth_router
from app.api.v1.questionnaires import router as questionnaires_router
from app.api.v1.ai import router as ai_router
from app.api.v1.journals import router as journals_router
from app.api.v1.dashboard import router as dashboard_router
from app.api.v1.community import router as community_router
from app.api.v1.professionals import router as professionals_router
from app.api.v1.tarot import router as tarot_router
from app.api.v1.numerology import router as numerology_router
from app.api.v1.profile import router as profile_router
from app.api.v1.vip import router as vip_router
from app.api.v1.notifications import router as notifications_router
from app.api.v1.admin import router as admin_router
from app.api.v1.professional import router as pro_portal_router
from app.api.v1.consultation_chat import router as consultation_chat_router
from app.api.v1.social_messenger import router as social_messenger_router
from app.api.v1.consents import router as consents_router
from app.api.v1.wellness import router as wellness_router
from app.api.v1.news import router as news_router
from app.api.v1.reader_applications import router as reader_applications_router
from app.api.v1.consultation_chat_extensions import router as consultation_chat_ext_router

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Initialize database schema (skip in production containers when Alembic manages DDL)
if not settings.SKIP_STARTUP_DDL:
    if is_pg_backend():
        PGBase.metadata.create_all(bind=engine)
    else:
        Base.metadata.create_all(bind=engine)


@asynccontextmanager
async def lifespan(app: FastAPI):
    if is_pg_backend():
        logger.info("Khởi chạy ứng dụng ở chế độ PostgreSQL (SQLAlchemy 2.0) — không kết nối MongoDB.")
        yield
        logger.info("Dừng ứng dụng PostgreSQL.")
    else:
        # Startup: Connect to MongoDB Atlas and verify index
        logger.info("Khởi chạy ứng dụng: Đang kết nối cơ sở dữ liệu MongoDB Atlas...")
        await MongoDBManager.connect()
        yield
        # Shutdown: Close MongoDB connection pool
        logger.info("Dừng ứng dụng: Đang đóng kết nối MongoDB Atlas...")
        await MongoDBManager.close()


app = FastAPI(
    title=settings.PROJECT_NAME,
    openapi_url=f"{settings.API_V1_STR}/openapi.json",
    description="MIND TRACE AI - Vietnamese-first AI-powered mental wellness API platform.",
    version="1.0.0",
    lifespan=lifespan,
)

# Response compression (significant bandwidth win for JSON payloads)
app.add_middleware(GZipMiddleware, minimum_size=1000)

# CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Lightweight per-IP sliding-window rate limiter (protects <100-user MVP from abuse/polling bursts)
_RATE_BUCKETS: dict[str, deque[float]] = defaultdict(deque)
_STRICT_PATHS = ("/api/v1/auth/login", "/api/v1/auth/register", "/api/v1/ai/chat")


@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next):
    path = request.url.path
    if path in ("/health", "/ready", "/"):
        return await call_next(request)
    client_ip = (
        request.headers.get("cf-connecting-ip")
        or request.headers.get("x-forwarded-for", "").split(",")[0].strip()
        or (request.client.host if request.client else "unknown")
    )
    # Do not throttle local automated test client
    if client_ip in ("testclient",):
        return await call_next(request)

    is_strict = any(path.startswith(p) for p in _STRICT_PATHS)
    limit = settings.AUTH_RATE_LIMIT_PER_MINUTE if is_strict else settings.RATE_LIMIT_PER_MINUTE
    bucket_key = f"{'strict' if is_strict else 'gen'}:{client_ip}"
    now = time.monotonic()
    q = _RATE_BUCKETS[bucket_key]
    while q and (now - q[0]) > 60.0:
        q.popleft()
    if len(q) >= limit:
        return JSONResponse(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            content={"detail": "Bạn gửi yêu cầu quá nhanh. Vui lòng chờ một chút rồi thử lại."},
        )
    q.append(now)
    return await call_next(request)

# Register versioned API v1 routers
app.include_router(auth_router, prefix=settings.API_V1_STR)
app.include_router(questionnaires_router, prefix=settings.API_V1_STR)
app.include_router(ai_router, prefix=settings.API_V1_STR)
app.include_router(journals_router, prefix=settings.API_V1_STR)
app.include_router(dashboard_router, prefix=settings.API_V1_STR)
app.include_router(community_router, prefix=settings.API_V1_STR)
app.include_router(professionals_router, prefix=settings.API_V1_STR)
app.include_router(tarot_router, prefix=settings.API_V1_STR)
app.include_router(numerology_router, prefix=settings.API_V1_STR)
app.include_router(profile_router, prefix=settings.API_V1_STR)
app.include_router(vip_router, prefix=settings.API_V1_STR)
app.include_router(notifications_router, prefix=settings.API_V1_STR)
app.include_router(admin_router, prefix=settings.API_V1_STR)
app.include_router(pro_portal_router, prefix=settings.API_V1_STR)
app.include_router(consultation_chat_router, prefix=settings.API_V1_STR)
app.include_router(social_messenger_router, prefix=settings.API_V1_STR)
app.include_router(consents_router, prefix=settings.API_V1_STR)
app.include_router(wellness_router, prefix=settings.API_V1_STR)
app.include_router(news_router, prefix=settings.API_V1_STR)
app.include_router(reader_applications_router, prefix=settings.API_V1_STR)
app.include_router(consultation_chat_ext_router, prefix=settings.API_V1_STR)


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "service": settings.PROJECT_NAME,
        "version": "1.0.0",
        "database_backend": settings.DATABASE_BACKEND,
        "ai_provider": settings.AI_PROVIDER,
        "payments_enabled": settings.PAYMENTS_ENABLED,
    }


@app.get("/ready")
def readiness_check():
    """Readiness probe for Docker / Cloudflare / Azure Container Apps — verifies live DB connectivity."""
    try:
        with SessionLocal() as db:
            db.execute(text("SELECT 1")).scalar_one()
        return {
            "status": "ready",
            "database": "connected",
            "database_backend": settings.DATABASE_BACKEND,
        }
    except Exception as exc:
        logger.error("Readiness DB check failed: %s", exc)
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={"status": "not_ready", "database": "unreachable"},
        )


@app.get("/")
def root():
    return {
        "message": "Welcome to Mind Trace AI API",
        "docs": "/docs",
        "api_v1": settings.API_V1_STR,
    }

