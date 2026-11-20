from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    PROJECT_NAME: str = "Mind Trace AI"
    API_V1_STR: str = "/api/v1"
    SECRET_KEY: str = "mind-trace-ai-super-secret-key-change-in-production-2026"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days

    # Database (Relational / Legacy Modules)
    DATABASE_URL: str = "sqlite:///./mind_trace.db"
    POSTGRES_SERVER: str = "localhost"
    POSTGRES_USER: str = "postgres"
    POSTGRES_PASSWORD: str = "postgres"
    POSTGRES_DB: str = "mind_trace_ai"

    # MongoDB Atlas Configuration (User Accounts)
    MONGODB_URI: str = ""
    MONGODB_DB_NAME: str = "mind_trace_ai"

    # CORS
    BACKEND_CORS_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ]

    # AI Service Settings
    AI_PROVIDER: str = "mock"  # "mock", "gemini", "openai"
    AI_API_KEY: str = ""
    AI_MODEL_NAME: str = "gemini-1.5-flash"

    # Emergency Hotline Settings
    CRISIS_HOTLINE_PHONE: str = "1900 599 930"
    EMERGENCY_AMBULANCE_PHONE: str = "115"

    model_config = SettingsConfigDict(
        env_file=".env",
        case_sensitive=True,
        extra="allow",
    )


settings = Settings()
