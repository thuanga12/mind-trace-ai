"""Bộ quét và ẩn định danh trực tiếp (PII redaction & scanner) chạy cục bộ — ported from Project B.

Tự động ẩn email, CCCD (12 chữ số), số điện thoại VN (+84/84/0), ngày sinh, địa chỉ cơ bản
và tên người dùng trước khi gửi dữ liệu sang nhà cung cấp AI bên ngoài (Gemini).
"""

import re
from typing import List, Optional, Sequence, Tuple

_EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
_CCCD_RE = re.compile(r"(?<!\d)\d{12}(?!\d)")
_PHONE_RE = re.compile(r"(?<!\d)(?:\+84|84|0)(?:[\s.-]?\d){9}(?!\d)")
_DOB_RE = re.compile(
    r"\b(?:0?[1-9]|[12]\d|3[01])/(?:0?[1-9]|1[0-2])/(?:19|20)\d{2}\b"
    r"|\b(?:19|20)\d{2}-(?:0?[1-9]|1[0-2])-(?:0?[1-9]|[12]\d|3[01])\b"
)
_ADDRESS_RE = re.compile(
    r"(?i)\b(?:"
    r"số(?:\s+nhà)?\s+\d+[A-Za-z0-9/]*\s+(?:đường|phố|ngõ|hẻm|ngách)\s+[^\n,.;!?]{1,40}"
    r"|(?:phường|xã|quận|huyện|thành phố|tỉnh)\s+[^\n,.;!?]{2,40}"
    r")"
)

_REGEX_RULES: Tuple[Tuple[str, re.Pattern[str], str], ...] = (
    ("email", _EMAIL_RE, "[EMAIL]"),
    ("cccd", _CCCD_RE, "[CCCD]"),
    ("phone", _PHONE_RE, "[PHONE]"),
    ("dob", _DOB_RE, "[DOB]"),
    ("address", _ADDRESS_RE, "[ADDRESS]"),
)


def _build_name_patterns(known_names: Optional[Sequence[str]]) -> List[re.Pattern[str]]:
    if not known_names:
        return []
    cleaned = sorted(
        {name.strip() for name in known_names if isinstance(name, str) and len(name.strip()) >= 2},
        key=len,
        reverse=True,
    )
    return [re.compile(re.escape(name), re.IGNORECASE) for name in cleaned]


def scan(text: str, known_names: Optional[Sequence[str]] = None) -> List[str]:
    """Quét văn bản và trả về danh sách loại định danh phát hiện được (không chứa giá trị)."""
    if not text:
        return []
    detected: List[str] = []
    for name_pat in _build_name_patterns(known_names):
        if name_pat.search(text):
            if "name" not in detected:
                detected.append("name")
            break
    for field_type, pattern, _placeholder in _REGEX_RULES:
        if pattern.search(text) and field_type not in detected:
            detected.append(field_type)
    return detected


def redact(text: str, known_names: Optional[Sequence[str]] = None) -> str:
    """Ẩn các định danh trực tiếp trong văn bản; trả về chuỗi đã thay thế."""
    if not text:
        return text
    result = text
    for name_pat in _build_name_patterns(known_names):
        result = name_pat.sub("[NAME]", result)
    for _field_type, pattern, placeholder in _REGEX_RULES:
        result = pattern.sub(placeholder, result)
    return result
