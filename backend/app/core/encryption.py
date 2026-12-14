"""Field-level encryption (Fernet AES-128-CBC + HMAC-SHA256) and HMAC pseudonymization.

Adopted from Project B for Mind Trace AI unified PostgreSQL backend.
- Encrypts sensitive text fields (`journal_entries.content`, `ai_messages.content`, `identity_vault`).
- Computes blind index (`compute_blind_index`) for normalized email lookups.
- Never logs plaintext values or secrets.
"""

import base64
import hashlib
import hmac
from typing import Optional

from cryptography.fernet import Fernet, InvalidToken

from app.core.config import settings

ENC_PREFIX = "enc:v1:"


def _get_fernet() -> Fernet:
    raw_key = (settings.FIELD_ENCRYPTION_KEY or "").strip()
    if not raw_key:
        if settings.ENV == "production":
            raise RuntimeError("FIELD_ENCRYPTION_KEY is required in production.")
        derived = hashlib.sha256(f"dev-field-key:{settings.SECRET_KEY}".encode("utf-8")).digest()
        fernet_key = base64.urlsafe_b64encode(derived)
    else:
        try:
            Fernet(raw_key.encode("utf-8"))
            fernet_key = raw_key.encode("utf-8")
        except Exception:
            derived = hashlib.sha256(raw_key.encode("utf-8")).digest()
            fernet_key = base64.urlsafe_b64encode(derived)
    return Fernet(fernet_key)


def encrypt_field(plaintext: Optional[str]) -> Optional[str]:
    """Encrypt string to `enc:v1:<ciphertext>`. Idempotent if already encrypted."""
    if plaintext is None:
        return None
    if plaintext.startswith(ENC_PREFIX):
        return plaintext
    token = _get_fernet().encrypt(plaintext.encode("utf-8")).decode("utf-8")
    return f"{ENC_PREFIX}{token}"


def decrypt_field(value: Optional[str]) -> Optional[str]:
    """Decrypt `enc:v1:<ciphertext>`. Passes through legacy unencrypted strings cleanly."""
    if value is None:
        return None
    if not value.startswith(ENC_PREFIX):
        return value
    token = value[len(ENC_PREFIX):].encode("utf-8")
    try:
        return _get_fernet().decrypt(token).decode("utf-8")
    except InvalidToken as exc:
        raise ValueError("Unable to decrypt field (encryption key mismatch or corrupted ciphertext).") from exc


def pseudonymize_user_id(user_id: str) -> str:
    """Generate pseudonymous analytics subject_id via HMAC-SHA256."""
    secret = (settings.ANALYTICS_SECRET or "").strip()
    if not secret:
        if settings.ENV == "production":
            raise RuntimeError("ANALYTICS_SECRET is required in production.")
        secret = f"dev-analytics-secret:{settings.SECRET_KEY}"
    return hmac.new(secret.encode("utf-8"), user_id.encode("utf-8"), hashlib.sha256).hexdigest()


def compute_blind_index(value: str) -> str:
    """Compute HMAC-SHA256 blind index for normalized lowercase email."""
    normalized = value.strip().lower()
    secret = (settings.BLIND_INDEX_KEY or "").strip()
    if not secret:
        if settings.ENV == "production":
            raise RuntimeError("BLIND_INDEX_KEY is required in production.")
        secret = f"dev-blind-index:{settings.SECRET_KEY}"
    return hmac.new(secret.encode("utf-8"), normalized.encode("utf-8"), hashlib.sha256).hexdigest()
