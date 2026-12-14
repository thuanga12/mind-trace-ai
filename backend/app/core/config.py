import json
import os
from pathlib import Path
from typing import Annotated, List, Union
from pydantic import field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

# Automatically detect .env location (root or backend/.env)
_current_dir = Path(__file__).resolve().parent
_backend_dir = _current_dir.parent.parent
_env_path = _backend_dir / ".env"
_root_env_path = _backend_dir.parent / ".env"

_env_files = [str(_env_path)]
if _root_env_path.exists():
    _env_files.append(str(_root_env_path))


class Settings(BaseSettings):
    PROJECT_NAME: str = "Mind Trace AI"
    API_V1_STR: str = "/api/v1"
    ENV: str = "development"  # "development" | "staging" | "production"
    SECRET_KEY: str = "mind-trace-ai-super-secret-key-change-in-production-2026"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days

    # Field-level encryption & privacy secrets (from Project B)
    FIELD_ENCRYPTION_KEY: str = ""
    BLIND_INDEX_KEY: str = ""
    ANALYTICS_SECRET: str = ""
    AUDIT_HASH_KEY: str = ""
    CURSOR_SIGNING_KEY: str = ""
    IDEMPOTENCY_SECRET: str = ""

    # Database Selection & PostgreSQL Configuration
    DATABASE_BACKEND: str = "postgresql"  # "postgresql" | "mongodb"
    DATABASE_URL: str = "sqlite:///./mind_trace.db"
    POSTGRES_TEST_DATABASE_URL: str = ""
    POSTGRES_SERVER: str = "localhost"
    POSTGRES_USER: str = "postgres"
    POSTGRES_PASSWORD: str = "postgres"
    POSTGRES_DB: str = "mind_trace_ai"

    # MongoDB Atlas Configuration (User Accounts)
    MONGODB_URI: str = ""
    MONGODB_DB_NAME: str = "mind_trace_ai"

    # CORS (accepts either JSON list or comma-separated string in Render/Cloudflare env vars)
    BACKEND_CORS_ORIGINS: Annotated[List[str], NoDecode] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ]

    @field_validator("BACKEND_CORS_ORIGINS", mode="before")
    @classmethod
    def parse_cors_origins(cls, v: Union[str, List[str]]) -> List[str]:
        if isinstance(v, list):
            return [str(o).strip().rstrip("/") for o in v if str(o).strip()]
        if isinstance(v, str):
            raw = v.strip()
            if not raw:
                return []
            if raw.startswith("["):
                try:
                    parsed = json.loads(raw)
                    if isinstance(parsed, list):
                        return [str(o).strip().rstrip("/") for o in parsed if str(o).strip()]
                except json.JSONDecodeError:
                    pass
            return [o.strip().rstrip("/") for o in raw.split(",") if o.strip()]
        return []

    # AI Service Settings (Backend-only secrets, NEVER expose to frontend)
    AI_PROVIDER: str = "mock"  # "mock", "gemini", "openai"
    AI_API_KEY: str = ""
    AI_MODEL_NAME: str = "gemini-2.5-flash"
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.5-flash"
    GEMINI_TIMEOUT_SECONDS: float = 30.0
    AI_CHAT_RATE_LIMIT_MAX: int = 20
    AI_CHAT_RATE_LIMIT_WINDOW_MINUTES: int = 10

    # Emergency Hotline Settings
    CRISIS_HOTLINE_PHONE: str = "1900 599 930"
    EMERGENCY_AMBULANCE_PHONE: str = "115"

    # VIP & Payment Configuration (disabled by default for MVP until real bank/gateway integration)
    PAYMENTS_ENABLED: bool = False
    VIP_PLAN_NAME: str = "Mind Trace VIP"
    VIP_PLAN_PRICE: int = 99000
    VIP_PLAN_CURRENCY: str = "VND"
    VIP_PLAN_DURATION_DAYS: int = 30
    VIP_IS_DEMO_PRICE: bool = True
    PAYMENT_PROVIDER: str = "simulation"  # "simulation" | "vnpay" | "momo" | "stripe"
    PAYMENT_SIMULATION_ENABLED: bool = False

    # Production Runtime Tuning
    SKIP_STARTUP_DDL: bool = False
    RATE_LIMIT_PER_MINUTE: int = 180
    AUTH_RATE_LIMIT_PER_MINUTE: int = 25

    # Cloudinary Image Storage (Backend-only secrets, NEVER expose to frontend)
    CLOUDINARY_CLOUD_NAME: str = ""
    CLOUDINARY_API_KEY: str = ""
    CLOUDINARY_API_SECRET: str = ""
    CLOUDINARY_FOLDER: str = "mind-trace-ai/community"

    model_config = SettingsConfigDict(
        env_file=tuple(_env_files),
        case_sensitive=True,
        extra="allow",
    )



settings = Settings()
