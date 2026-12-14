"""Deterministic Pythagorean Numerology Engine (Zero LLM Math).

Rules documented & tested:
1. Vietnamese normalization:
   - Replace đ/Đ -> D, apply Unicode NFD decomposition, remove combining marks (diacritics),
     uppercase, keep A-Z only.
   - Example: "Nguyễn Minh Thuận" -> "NGUYEN MINH THUAN".
2. Pythagorean Letter-to-Number table:
   1: A, J, S | 2: B, K, T | 3: C, L, U | 4: D, M, V | 5: E, N, W
   6: F, O, X | 7: G, P, Y | 8: H, Q, Z | 9: I, R
3. Vowel rule (for Soul Urge vs Personality):
   - A, E, I, O, U are always vowels.
   - Y is treated as a vowel when not immediately adjacent to A, E, I, O, U in the same word.
4. Master numbers: 11, 22, 33 are preserved and not reduced further.
5. Life Path: reduce Day, Month, Year separately (preserving 11/22/33), sum, then reduce (preserving 11/22/33).
6. Personal Year: reduce Day + Month + target_year (preserving 11/22/33).
7. Birth Date Chart: counts of digits 1..9 from DDMMYYYY + missing numbers.
"""

from datetime import date, datetime
from typing import Any, Dict, List, Optional
import unicodedata

PYTHAGOREAN_MAP: Dict[str, int] = {
    "A": 1, "J": 1, "S": 1,
    "B": 2, "K": 2, "T": 2,
    "C": 3, "L": 3, "U": 3,
    "D": 4, "M": 4, "V": 4,
    "E": 5, "N": 5, "W": 5,
    "F": 6, "O": 6, "X": 6,
    "G": 7, "P": 7, "Y": 7,
    "H": 8, "Q": 8, "Z": 8,
    "I": 9, "R": 9,
}

MASTER_NUMBERS = {11, 22, 33}
CORE_VOWELS = {"A", "E", "I", "O", "U"}

NUMBER_MEANINGS: Dict[int, str] = {
    1: "Tiên phong, độc lập, chủ động khởi xướng và dẫn dắt.",
    2: "Hòa ái, lắng nghe, trực giác nhạy bén và kết nối hợp tác.",
    3: "Sáng tạo, biểu đạt ngôn ngữ, lạc quan và truyền cảm hứng.",
    4: "Vững vàng, kỷ luật, thực tế và xây dựng nền tảng bền bỉ.",
    5: "Tự do, linh hoạt thích nghi, yêu trải nghiệm và đổi mới.",
    6: "Yêu thương, trách nhiệm, chăm sóc gia đình và cộng đồng.",
    7: "Chiều sâu nội tâm, phân tích, chiêm nghiệm và tìm kiếm tri thức.",
    8: "Bản lĩnh điều hành, tầm nhìn chiến lược và năng lực thực thi.",
    9: "Bao dung, nhân đạo, lý tưởng rộng mở và phụng sự cộng đồng.",
    11: "Master 11 — Trực giác nhạy bén, truyền cảm hứng và nhận thức sâu sắc.",
    22: "Master 22 — Nhà kiến tạo lớn, kết hợp tầm nhìn dài hạn và thực thi vững chắc.",
    33: "Master 33 — Năng lượng từ bi, nâng đỡ và lan tỏa giá trị tích cực.",
}

DISCLAIMER_VI = (
    "LƯU Ý: Thần số học Pythagorean mang tính chiêm nghiệm và khám phá bản thân, "
    "KHÔNG phải công cụ đánh giá, chẩn đoán hay điều trị sức khỏe tâm thần."
)


def normalize_vietnamese_name(full_name: str) -> str:
    """Normalize Vietnamese full name into uppercase ASCII words (A-Z and spaces)."""
    raw = (full_name or "").strip()
    raw = raw.replace("đ", "d").replace("Đ", "D")
    nfd = unicodedata.normalize("NFD", raw)
    stripped = "".join(ch for ch in nfd if unicodedata.category(ch) != "Mn")
    cleaned_chars = [ch.upper() if ch.isalpha() else " " for ch in stripped]
    words = [w for w in "".join(cleaned_chars).split() if w]
    return " ".join(words)


def reduce_number(n: int, preserve_master: bool = True) -> int:
    """Iteratively sum digits until single digit (1..9) or Master Number (11, 22, 33)."""
    val = abs(int(n))
    while val > 9:
        if preserve_master and val in MASTER_NUMBERS:
            return val
        val = sum(int(d) for d in str(val))
    return val


def _is_vowel_in_word(word: str, idx: int) -> bool:
    ch = word[idx]
    if ch in CORE_VOWELS:
        return True
    if ch == "Y":
        prev_v = idx > 0 and word[idx - 1] in CORE_VOWELS
        next_v = idx < len(word) - 1 and word[idx + 1] in CORE_VOWELS
        return not (prev_v or next_v)
    return False


def validate_birth_date(birth_date_str: str) -> date:
    """Validate YYYY-MM-DD birth date string."""
    raw = (birth_date_str or "").strip()
    try:
        parsed = datetime.strptime(raw, "%Y-%m-%d").date()
    except ValueError:
        raise ValueError("Ngày sinh không hợp lệ. Vui lòng nhập đúng định dạng YYYY-MM-DD (ví dụ 1998-05-14).")
    today = date.today()
    if parsed.year < 1900 or parsed > today:
        raise ValueError(f"Năm sinh phải nằm trong khoảng từ 1900 đến {today.year} và không vượt quá ngày hiện tại.")
    return parsed


def calculate_life_path(birth_date: date) -> int:
    d_red = reduce_number(birth_date.day, preserve_master=True)
    m_red = reduce_number(birth_date.month, preserve_master=True)
    y_red = reduce_number(sum(int(c) for c in str(birth_date.year)), preserve_master=True)
    return reduce_number(d_red + m_red + y_red, preserve_master=True)


def calculate_expression_number(normalized_name: str) -> int:
    words = normalized_name.split()
    if not words:
        raise ValueError("Họ tên phải chứa ít nhất một chữ cái hợp lệ.")
    word_totals = [
        reduce_number(sum(PYTHAGOREAN_MAP[ch] for ch in w if ch in PYTHAGOREAN_MAP), preserve_master=True)
        for w in words
    ]
    return reduce_number(sum(word_totals), preserve_master=True)


def calculate_soul_urge_number(normalized_name: str) -> int:
    words = normalized_name.split()
    total = 0
    for w in words:
        vowel_sum = sum(
            PYTHAGOREAN_MAP[ch]
            for i, ch in enumerate(w)
            if ch in PYTHAGOREAN_MAP and _is_vowel_in_word(w, i)
        )
        if vowel_sum > 0:
            total += reduce_number(vowel_sum, preserve_master=True)
    return reduce_number(total, preserve_master=True) if total > 0 else 0


def calculate_personality_number(normalized_name: str) -> int:
    words = normalized_name.split()
    total = 0
    for w in words:
        cons_sum = sum(
            PYTHAGOREAN_MAP[ch]
            for i, ch in enumerate(w)
            if ch in PYTHAGOREAN_MAP and not _is_vowel_in_word(w, i)
        )
        if cons_sum > 0:
            total += reduce_number(cons_sum, preserve_master=True)
    return reduce_number(total, preserve_master=True) if total > 0 else 0


def calculate_personal_year(birth_date: date, target_year: Optional[int] = None) -> int:
    year = target_year or date.today().year
    d_red = reduce_number(birth_date.day, preserve_master=False)
    m_red = reduce_number(birth_date.month, preserve_master=False)
    y_red = reduce_number(sum(int(c) for c in str(year)), preserve_master=False)
    return reduce_number(d_red + m_red + y_red, preserve_master=True)


def build_birth_date_chart(birth_date: date) -> Dict[str, Any]:
    digits_str = f"{birth_date.day:02d}{birth_date.month:02d}{birth_date.year:04d}"
    counts: Dict[str, int] = {str(i): 0 for i in range(1, 10)}
    for ch in digits_str:
        if ch in counts:
            counts[ch] += 1
    present = [int(k) for k, v in counts.items() if v > 0]
    missing = [int(k) for k, v in counts.items() if v == 0]
    # Standard 3x3 Pythagorean grid rows: [3,6,9], [2,5,8], [1,4,7]
    grid = [
        [counts["3"], counts["6"], counts["9"]],
        [counts["2"], counts["5"], counts["8"]],
        [counts["1"], counts["4"], counts["7"]],
    ]
    return {
        "digits_source": digits_str,
        "counts": counts,
        "present_numbers": present,
        "missing_numbers": missing,
        "grid_rows": grid,
    }


def compute_full_numerology_report(
    full_name: str,
    birth_date_str: str,
    target_year: Optional[int] = None,
) -> Dict[str, Any]:
    """Compute complete Pythagorean Numerology report deterministically."""
    normalized = normalize_vietnamese_name(full_name)
    if not normalized or len(normalized.replace(" ", "")) < 2:
        raise ValueError("Họ tên cần có ít nhất 2 chữ cái để tính Thần số học.")

    birth_date = validate_birth_date(birth_date_str)
    year = target_year or date.today().year
    if year < 1900 or year > 2100:
        raise ValueError("Năm tính toán không hợp lệ (1900–2100).")

    life_path = calculate_life_path(birth_date)
    expression = calculate_expression_number(normalized)
    soul_urge = calculate_soul_urge_number(normalized)
    personality = calculate_personality_number(normalized)
    personal_year = calculate_personal_year(birth_date, year)
    birth_chart = build_birth_date_chart(birth_date)

    return {
        "input_full_name": full_name.strip(),
        "normalized_name": normalized,
        "birth_date": birth_date.strftime("%Y-%m-%d"),
        "target_year": year,
        "life_path_number": life_path,
        "expression_number": expression,
        "soul_urge_number": soul_urge,
        "personality_number": personality,
        "personal_year_number": personal_year,
        "birth_date_chart": birth_chart,
        "meanings": {
            "life_path": NUMBER_MEANINGS.get(life_path, ""),
            "expression": NUMBER_MEANINGS.get(expression, ""),
            "soul_urge": NUMBER_MEANINGS.get(soul_urge, ""),
            "personality": NUMBER_MEANINGS.get(personality, ""),
            "personal_year": NUMBER_MEANINGS.get(personal_year, ""),
        },
        "rules_version": "pythagorean-vi-v1",
        "disclaimer": DISCLAIMER_VI,
    }
