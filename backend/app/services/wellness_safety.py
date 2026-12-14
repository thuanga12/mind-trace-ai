"""Independent Safety Engine for Adaptive Wellness Plan.

Design rules:
1. Completely independent of Gemini AI — runs deterministically on server side.
2. Detects self-harm / crisis signals in any user-submitted check-in, note, or reflection.
3. Detects persistent distress signals (repeated low mood/energy check-ins or elevated DASS-21
   history) and gently encourages professional support WITHOUT diagnosing or gating access
   to specialists behind checklist completion.
4. Enforces strict non-diagnostic language.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any, Dict, List, Optional, Sequence

from app.services.crisis_detector import CrisisDetector

NON_DIAGNOSTIC_DISCLAIMER_VI = (
    "Lộ trình tự chăm sóc này chỉ mang tính hỗ trợ thói quen tinh thần hằng ngày, "
    "không phải chẩn đoán y khoa hay phác đồ điều trị. Bạn có thể kết nối chuyên gia bất cứ lúc nào "
    "mà không cần hoàn thành bất kỳ danh sách hoạt động nào."
)


@dataclass(frozen=True)
class SafetyEvaluation:
    level: str  # "normal" | "encourage_support" | "crisis"
    is_crisis: bool
    encourage_professional: bool
    detected_flags: List[str]
    message_vi: str
    emergency_contacts: Optional[Dict[str, str]]
    disclaimer_vi: str

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


class WellnessSafetyEngine:
    """Deterministic, independent safety guardrail for Adaptive Wellness Plan."""

    @staticmethod
    def evaluate(
        *,
        texts: Sequence[Optional[str]] = (),
        recent_mood_scores: Sequence[int] = (),
        recent_energy_levels: Sequence[int] = (),
        latest_dass_severity: Optional[str] = None,
    ) -> SafetyEvaluation:
        flags: List[str] = []

        # 1. Self-harm / crisis text check (independent of DASS-21 score & Gemini)
        for text in texts:
            if not text or not text.strip():
                continue
            res = CrisisDetector.detect(text)
            if res.is_crisis:
                flags.extend(res.detected_types or ["self_harm_crisis"])
                return SafetyEvaluation(
                    level="crisis",
                    is_crisis=True,
                    encourage_professional=True,
                    detected_flags=sorted(set(flags)),
                    message_vi=(
                        "Mình nhận thấy bạn đang trải qua cảm giác rất nặng nề và có thể đang không an toàn. "
                        "Bạn không cần thực hiện bất kỳ hoạt động tự chăm sóc nào lúc này — sự an toàn của bạn là ưu tiên số 1. "
                        f"Xin hãy liên hệ ngay người thân đáng tin cậy, Tổng đài hỗ trợ tâm lý {res.emergency_contacts.get('phone', '1900 599 930')} "
                        f"hoặc Cấp cứu {res.emergency_contacts.get('emergency_phone', '115')}."
                    ),
                    emergency_contacts=res.emergency_contacts,
                    disclaimer_vi=NON_DIAGNOSTIC_DISCLAIMER_VI,
                )

        # 2. Persistent distress or elevated DASS-21 (encourage specialist, NEVER diagnose)
        low_mood_count = sum(1 for m in recent_mood_scores[:7] if m <= 2)
        low_energy_count = sum(1 for e in recent_energy_levels[:7] if e <= 2)

        if low_mood_count >= 3:
            flags.append("persistent_low_mood")
        if low_energy_count >= 3:
            flags.append("persistent_low_energy")

        sev_norm = (latest_dass_severity or "").strip().lower()
        if sev_norm in {"severe", "extremely_severe", "moderately_severe", "high"}:
            flags.append("elevated_dass_history")

        if flags:
            return SafetyEvaluation(
                level="encourage_support",
                is_crisis=False,
                encourage_professional=True,
                detected_flags=sorted(set(flags)),
                message_vi=(
                    "Gần đây bạn có nhiều ngày cảm thấy mệt mỏi hoặc nặng nề. "
                    "Việc trò chuyện trực tiếp cùng chuyên gia tâm lý luôn sẵn sàng bất cứ lúc nào — "
                    "bạn không cần phải chờ hết tháng hay hoàn thành checklist mới có thể tìm sự hỗ trợ chuyên môn."
                ),
                emergency_contacts=None,
                disclaimer_vi=NON_DIAGNOSTIC_DISCLAIMER_VI,
            )

        return SafetyEvaluation(
            level="normal",
            is_crisis=False,
            encourage_professional=False,
            detected_flags=[],
            message_vi="",
            emergency_contacts=None,
            disclaimer_vi=NON_DIAGNOSTIC_DISCLAIMER_VI,
        )
