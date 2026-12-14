"""Safety & moderation policy helpers for Tarot / Numerology providers (PROFESSIONAL role).

Enforces Phase 5 & Phase 6 guardrails:
- Providers cannot advertise Tarot or Numerology as a medical cure or clinical therapy.
- Only Admin-approved, non-hidden providers appear in the public directory or accept bookings.
- Service types are validated against each provider's declared `provider_type`.
"""

from __future__ import annotations

import re
from typing import Iterable, Optional
from fastapi import HTTPException, status

VALID_PROVIDER_TYPES = {"TAROT_READER", "NUMEROLOGY_READER", "BOTH"}
VALID_MODERATION_STATUSES = {"pending", "approved", "rejected", "hidden"}
VALID_BOOKING_SERVICE_TYPES = {"TAROT", "NUMEROLOGY", "BOTH"}

# Phrases that falsely claim Tarot/Numerology cures or clinically treats mental illness
PROHIBITED_MEDICAL_CLAIM_PATTERNS = [
    r"chữa\s+(khỏi\s+)?trầm\s*cảm",
    r"điều\s*trị\s+trầm\s*cảm",
    r"chữa\s+(khỏi\s+)?rối\s*loạn\s*lo\s*âu",
    r"điều\s*trị\s+rối\s*loạn\s*tâm\s*(thần|lý)",
    r"chữa\s+(khỏi\s+)?bệnh\s*tâm\s*(thần|lý)",
    r"trị\s*liệu\s+tâm\s*thần",
    r"chẩn\s*đoán\s+(y\s*khoa|bệnh\s*tâm\s*(thần|lý))",
    r"thay\s*thế\s+(bác\s*sĩ|thuốc|điều\s*trị\s*y\s*khoa)",
    r"dừng\s+uống\s+thuốc",
    r"cure\s+depression",
    r"treat\s+clinical\s+depression",
]

_COMPILED_PATTERNS = [re.compile(pat, flags=re.IGNORECASE) for pat in PROHIBITED_MEDICAL_CLAIM_PATTERNS]


def validate_no_medical_claims(*texts: Optional[str]) -> None:
    """Raise HTTP 400 if any text advertises Tarot/Numerology as medical treatment."""
    for raw in texts:
        if not raw:
            continue
        text = str(raw).strip()
        for pattern in _COMPILED_PATTERNS:
            if pattern.search(text):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=(
                        "Nội dung hồ sơ vi phạm chính sách an toàn: Không được quảng cáo Tarot hoặc "
                        "Thần số học như phương pháp chẩn đoán, chữa trị trầm cảm hay thay thế điều trị y khoa."
                    ),
                )


def validate_no_medical_claims_list(items: Optional[Iterable[str]]) -> None:
    if not items:
        return
    validate_no_medical_claims(*list(items))


def is_provider_publicly_visible(pro: dict) -> bool:
    """Only Admin-approved, verified, non-hidden providers may appear in public directory."""
    if not pro:
        return False
    if bool(pro.get("is_hidden", False)):
        return False
    mod_status = str(pro.get("moderation_status") or ("approved" if pro.get("is_verified") else "pending")).lower()
    if mod_status != "approved":
        return False
    if not bool(pro.get("is_verified", False)):
        return False
    return True


def matches_provider_filter(provider_type: str, filter_value: Optional[str]) -> bool:
    """Filter providers by TAROT, NUMEROLOGY, BOTH, TAROT_READER, or NUMEROLOGY_READER."""
    if not filter_value or filter_value.strip().upper() == "ALL":
        return True
    fv = filter_value.strip().upper()
    pt = (provider_type or "BOTH").strip().upper()
    if fv == "TAROT":
        return pt in {"TAROT_READER", "BOTH"}
    if fv == "NUMEROLOGY":
        return pt in {"NUMEROLOGY_READER", "BOTH"}
    if fv in VALID_PROVIDER_TYPES:
        return pt == fv
    return True


def provider_accepts_service(provider_type: str, service_type: str) -> bool:
    pt = (provider_type or "BOTH").strip().upper()
    st = (service_type or "TAROT").strip().upper()
    if pt == "BOTH":
        return st in VALID_BOOKING_SERVICE_TYPES
    if pt == "TAROT_READER":
        return st == "TAROT"
    if pt == "NUMEROLOGY_READER":
        return st == "NUMEROLOGY"
    return False
