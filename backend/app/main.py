from contextlib import asynccontextmanager
from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import logging

from app.core.config import settings
from app.core.database import engine, Base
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

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Initialize database schema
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

# CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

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


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "service": settings.PROJECT_NAME,
        "version": "1.0.0",
        "database_backend": settings.DATABASE_BACKEND,
        "ai_provider": settings.AI_PROVIDER,
    }


@app.get("/")
def root():
    return {
        "message": "Welcome to Mind Trace AI API",
        "docs": "/docs",
        "api_v1": settings.API_V1_STR,
    }

