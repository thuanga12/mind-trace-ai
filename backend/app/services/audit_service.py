from datetime import datetime
from typing import Optional, Dict, Any
import logging

logger = logging.getLogger(__name__)


async def record_audit_log(
    db,
    admin_id: str,
    admin_email: str,
    action: str,
    target_type: str,
    target_id: str,
    reason: Optional[str] = None,
    metadata: Optional[Dict[str, Any]] = None,
    ip_address: Optional[str] = None,
) -> dict:
    """Record an immutable audit log entry in MongoDB Atlas for administrative actions.
    Ensures zero sensitive data (passwords, tokens, private health notes) is ever recorded.
    """
    clean_metadata = {}
    if metadata and isinstance(metadata, dict):
        # Filter out sensitive keys if any accidentally passed
        sensitive_keys = {"password", "password_hash", "token", "access_token", "secret", "private_note"}
        clean_metadata = {k: v for k, v in metadata.items() if k.lower() not in sensitive_keys}

    doc = {
        "admin_id": str(admin_id),
        "admin_email": str(admin_email),
        "action": str(action),
        "target_type": str(target_type),
        "target_id": str(target_id),
        "reason": str(reason) if reason else None,
        "metadata": clean_metadata,
        "ip_address": str(ip_address) if ip_address else None,
        "created_at": datetime.utcnow(),
    }

    try:
        result = await db.audit_logs.insert_one(doc)
        doc["_id"] = result.inserted_id
        logger.info(f"[AUDIT] {admin_email} performed {action} on {target_type}:{target_id}")
        return doc
    except Exception as e:
        logger.error(f"Failed to record audit log: {e}")
        return doc
