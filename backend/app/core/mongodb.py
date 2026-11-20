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
            # serverSelectionTimeoutMS=8000 to avoid long hangs
            # tlsCAFile=certifi.where() fixes SSL/TLS issues on Windows with Atlas
            cls.client = AsyncMongoClient(
                uri,
                serverSelectionTimeoutMS=8000,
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
            await db.community_posts.create_index([("created_at", -1)])
            await db.community_posts.create_index([("author_id", 1)])
            await db.community_reports.create_index([("post_id", 1), ("created_at", -1)])
            await db.appointments.create_index([("user_id", 1), ("created_at", -1)])
            await db.appointments.create_index(
                [("professional_id", 1), ("scheduled_time", 1)],
                unique=True,
                partialFilterExpression={"status": {"$in": ["confirmed", "pending"]}},
            )
            await db.professionals.create_index("id", unique=True)
            await db.tarot_readings.create_index([("user_id", 1), ("created_at", -1)])
            await db.numerology_records.create_index([("user_id", 1), ("created_at", -1)])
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
        if not cls.is_connected or not cls.client:
            raise RuntimeError(
                cls.connection_error
                or "Cơ sở dữ liệu MongoDB Atlas chưa sẵn sàng. Vui lòng kiểm tra MONGODB_URI và kết nối mạng."
            )
        return cls.client[cls.db_name]


async def get_mongodb():
    """Dependency helper to get the active MongoDB database."""
    return MongoDBManager.get_db()
