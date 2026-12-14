import logging
import re
from typing import Optional
import certifi
from pymongo import AsyncMongoClient
from app.core.config import settings

logger = logging.getLogger(__name__)


def mask_mongo_uri(uri: str) -> str:
    """Mask password in MongoDB connection URI for safe logging."""
    if not uri:
        return ""
    # Mask password between user:password@
    return re.sub(r"(://[^:]+:)([^@]+)(@)", r"\1*****\3", uri)


class MongoDBManager:
    client: Optional[AsyncMongoClient] = None
    db_name: str = "mind_trace_ai"
    is_connected: bool = False
    connection_error: Optional[str] = None
    _pg_adapter = None
    _pg_adapter_override = None

    @classmethod
    def set_pg_adapter_override(cls, adapter) -> None:
        cls._pg_adapter_override = adapter

    @classmethod
    def _is_pg_mode(cls) -> bool:
        return settings.DATABASE_BACKEND.strip().lower() in {"postgresql", "postgres", "pg", "sql"}

    @classmethod
    async def connect(cls):
        uri = settings.MONGODB_URI
        cls.db_name = settings.MONGODB_DB_NAME or "mind_trace_ai"

        if not uri:
            cls.is_connected = False
            cls.connection_error = "MONGODB_URI chưa được cấu hình trong backend/.env."
            logger.warning(cls.connection_error)
            return

        masked_uri = mask_mongo_uri(uri)
        logger.info(f"Đang kết nối MongoDB Atlas: {masked_uri} (Database: {cls.db_name})...")

        try:
            # serverSelectionTimeoutMS=5000 to avoid long hangs
            # tlsCAFile=certifi.where() fixes SSL/TLS issues on Windows with Atlas
            cls.client = AsyncMongoClient(
                uri,
                serverSelectionTimeoutMS=5000,
                tlsCAFile=certifi.where(),
            )
            # Verify connectivity via ping
            await cls.client.admin.command("ping")
            cls.is_connected = True
            cls.connection_error = None
            logger.info("Kết nối MongoDB Atlas thành công (Ping OK).")

            # Create or ensure unique index on normalized email in 'users' collection
            db = cls.client[cls.db_name]
            await db.users.create_index("email", unique=True)
            await db.journals.create_index([("user_id", 1), ("created_at", -1)])
            await db.screening_results.create_index([("user_id", 1), ("created_at", -1)])
            await db.emotion_checkins.create_index([("user_id", 1), ("created_at", -1)])
            await db.ai_analyses.create_index([("user_id", 1), ("created_at", -1)])
            await db.ai_conversations.create_index([("user_id", 1), ("updated_at", -1)])
            await db.ai_messages.create_index([("conversation_id", 1), ("created_at", 1)])
            await db.ai_chat_usage.create_index([("user_id", 1), ("created_at", -1)])
            await db.notifications.create_index([("user_id", 1), ("created_at", -1)])
            await db.community_posts.create_index([("created_at", -1)])
            await db.community_posts.create_index([("author_id", 1)])
            await db.community_posts.create_index([("status", 1), ("created_at", -1)])
            await db.community_media_uploads.create_index("public_id", unique=True)
            await db.community_media_uploads.create_index([("uploader_id", 1), ("created_at", -1)])
            await db.community_reports.create_index([("post_id", 1), ("created_at", -1)])
            await db.appointments.create_index([("user_id", 1), ("created_at", -1)])
            await db.appointments.create_index(
                [("professional_id", 1), ("scheduled_time", 1)],
                unique=True,
                partialFilterExpression={"status": {"$in": ["confirmed", "pending"]}},
            )
            await db.professionals.create_index("id", unique=True)
            await db.tarot_readings.create_index([("user_id", 1), ("created_at", -1)])
            await db.guest_tarot_usage.create_index([("session_id", 1), ("date_vn", 1)], unique=True)
            await db.numerology_records.create_index([("user_id", 1), ("created_at", -1)])
            await db.vip_orders.create_index("order_code", unique=True)
            await db.vip_orders.create_index("idempotency_key", unique=True, sparse=True)
            await db.vip_orders.create_index([("user_id", 1), ("created_at", -1)])
            await db.research_text_samples.create_index([("participant_code", 1), ("created_at", -1)])
            await db.audit_logs.create_index([("created_at", -1)])
            await db.audit_logs.create_index([("admin_id", 1), ("created_at", -1)])
            await db.consultation_notes.create_index([("professional_id", 1), ("created_at", -1)])
            await db.consultation_notes.create_index([("professional_id", 1), ("client_id", 1)])
            await db.consultation_conversations.create_index([("user_id", 1), ("professional_id", 1)], unique=True)
            await db.consultation_conversations.create_index([("last_message_at", -1)])
            await db.consultation_messages.create_index([("conversation_id", 1), ("created_at", 1)])
            await db.consultation_messages.create_index([("appointment_id", 1), ("created_at", 1)])
            await db.consultation_messages.create_index([("recipient_id", 1), ("is_read", 1)])
            await db.friendships.create_index("pair_key", unique=True)
            await db.friendships.create_index([("addressee_id", 1), ("status", 1)])
            await db.direct_messages.create_index([("pair_key", 1), ("created_at", 1)])
            await db.direct_messages.create_index([("recipient_id", 1), ("is_read", 1)])
            await db.professionals.create_index("user_id", sparse=True)
            logger.info("Đã xác nhận Unique Index và Query Indexes trên MongoDB Atlas.")
        except Exception as e:
            cls.is_connected = False
            error_msg = str(e)
            # Mask any URI substring in error messages to prevent credential leaks
            if uri in error_msg:
                error_msg = error_msg.replace(uri, masked_uri)
            cls.connection_error = f"Lỗi kết nối MongoDB Atlas: {type(e).__name__} - {error_msg}"
            logger.error(cls.connection_error)

    @classmethod
    async def close(cls):
        if cls.client:
            await cls.client.close()
            cls.client = None
            cls.is_connected = False
            logger.info("Đã đóng kết nối MongoDB Atlas.")

    @classmethod
    def get_db(cls):
        if cls._is_pg_mode():
            if cls._pg_adapter_override is not None:
                return cls._pg_adapter_override
            if cls._pg_adapter is None:
                from app.core.database import SessionLocal
                from app.repositories.pg_store import PGDatabaseAdapter

                cls._pg_adapter = PGDatabaseAdapter(SessionLocal)
            return cls._pg_adapter
        if not cls.is_connected or not cls.client:
            raise RuntimeError(
                cls.connection_error
                or "Cơ sở dữ liệu MongoDB Atlas chưa sẵn sàng. Vui lòng kiểm tra MONGODB_URI và kết nối mạng."
            )
        return cls.client[cls.db_name]


async def get_mongodb():
    """Dependency helper to get the active MongoDB database."""
    return MongoDBManager.get_db()
