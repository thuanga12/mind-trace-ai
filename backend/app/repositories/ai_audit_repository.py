"""Repository ghi ai_gateway_audit với user_id_hash (HMAC-SHA256) và allowlist — ported from Project B."""

from datetime import datetime, timedelta, timezone
import hashlib
import hmac
from typing import Optional, Sequence

from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.pg.base import generate_uuid
from app.models.pg.schema import PGAIGatewayAudit

AUDIT_RETENTION_DAYS = 365
_DEV_AUDIT_HASH_FALLBACK = "dev-audit-hash-key-not-for-production"

ALLOWED_DETECTED_TYPES = {"name", "email", "cccd", "phone", "dob", "address", "self_harm_crisis"}
ALLOWED_SENT_FIELDS = {"message", "history", "emotion_text"}


def compute_user_id_hash(user_id: Optional[str]) -> Optional[str]:
    if not user_id:
        return None
    key = (getattr(settings, "AUDIT_HASH_KEY", "") or "").strip()
    if not key:
        if (settings.ENV or "").strip().lower() == "production":
            raise RuntimeError("ENV=production bắt buộc phải cấu hình AUDIT_HASH_KEY.")
        key = _DEV_AUDIT_HASH_FALLBACK
    return hmac.new(key.encode("utf-8"), str(user_id).encode("utf-8"), hashlib.sha256).hexdigest()


class AIAuditRepository:
    @staticmethod
    def record_audit(
        db: Session,
        *,
        request_id: Optional[str],
        user_id: Optional[str],
        task_type: str,
        provider: str,
        status: str,
        detected_types: Optional[Sequence[str]] = None,
        sent_fields: Optional[Sequence[str]] = None,
    ) -> PGAIGatewayAudit:
        det_list = [str(x).strip() for x in (detected_types or []) if str(x).strip() in ALLOWED_DETECTED_TYPES]
        fields_list = [str(x).strip() for x in (sent_fields or []) if str(x).strip() in ALLOWED_SENT_FIELDS]

        now_utc = datetime.now(timezone.utc)
        row = PGAIGatewayAudit(
            id=generate_uuid(),
            created_at=now_utc,
            request_id=request_id,
            user_id_hash=compute_user_id_hash(user_id),
            task_type=task_type,
            provider=provider,
            status=status,
            detected_types=det_list or None,
            sent_fields=fields_list or None,
            retention_until=now_utc + timedelta(days=AUDIT_RETENTION_DAYS),
        )
        db.add(row)
        db.commit()
        db.refresh(row)
        return row
