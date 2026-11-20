from typing import Dict, Any, Tuple
from app.core.config import settings

CRISIS_KEYWORDS = [
    "tự tử",
    "chết",
    "tự hại",
    "muốn chết",
    "không muốn sống",
    "kết thúc cuộc sống",
    "cắt cổ tay",
    "nhảy lầu",
    "uống thuốc ngủ",
    "chấm dứt tất cả",
    "buông xuôi tất cả",
    "hết hy vọng",
]


class CrisisService:
    @staticmethod
    def detect_crisis_signal(text: str) -> Tuple[bool, Dict[str, str]]:
        """
        Detect crisis signals and provide immediate emergency contact details.
        """
        text_lower = text.lower()
        has_signal = any(kw in text_lower for kw in CRISIS_KEYWORDS)

        contacts = {
            "hotline_name": "Đường dây nóng hỗ trợ tâm lý Ngày Mai",
            "phone": settings.CRISIS_HOTLINE_PHONE,
            "emergency_phone": settings.EMERGENCY_AMBULANCE_PHONE,
            "availability": "Miễn phí & Bảo mật",
            "message": "Nếu bạn đang có suy nghĩ tự làm hại hoặc cảm thấy không thể chịu đựng thêm nữa, xin vui lòng gọi ngay để được trợ giúp y tế khẩn cấp.",
        }

        return has_signal, contacts

