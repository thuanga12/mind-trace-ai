"""Bộ phát hiện tín hiệu khủng hoảng tự hại chạy cục bộ (không lưu nội dung) — ported from Project B."""

from dataclasses import dataclass
from typing import Dict, List

from app.services.crisis_service import CRISIS_KEYWORDS, CrisisService


@dataclass(frozen=True)
class CrisisDetectionResult:
    is_crisis: bool
    detected_types: List[str]
    emergency_contacts: Dict[str, str]


class CrisisDetector:
    """Phát hiện từ khóa tự hại cục bộ bằng cách tái sử dụng CrisisService."""

    @staticmethod
    def detect(text: str) -> CrisisDetectionResult:
        has_signal, contacts = CrisisService.detect_crisis_signal(text or "")
        detected_types: List[str] = []
        if has_signal:
            text_lower = (text or "").lower()
            if any(kw in text_lower for kw in CRISIS_KEYWORDS):
                detected_types.append("self_harm_crisis")
        return CrisisDetectionResult(
            is_crisis=has_signal,
            detected_types=detected_types,
            emergency_contacts=contacts,
        )
