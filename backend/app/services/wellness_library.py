"""Curated, vetted non-clinical Activity Library for Adaptive Wellness Plan.

All daily activity recommendations (whether rule-based or Gemini-assisted) MUST be selected
strictly from this approved library. Gemini is NEVER allowed to invent unapproved clinical
or therapeutic exercises.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Dict, List, Optional, Sequence


@dataclass(frozen=True)
class WellnessActivity:
    id: str
    title: str
    category: str  # grounding | breathing | gentle_movement | reflection | rest_social
    duration_minutes: int
    energy_required: str  # low | medium | high
    intensity: str  # ultra_gentle | gentle | moderate
    needs_tags: tuple[str, ...]
    short_description: str
    guide_steps: tuple[str, ...]

    def to_dict(self, *, duration_override: Optional[int] = None) -> Dict:
        data = asdict(self)
        data["needs_tags"] = list(self.needs_tags)
        data["guide_steps"] = list(self.guide_steps)
        if duration_override is not None:
            data["duration_minutes"] = max(2, min(30, int(duration_override)))
        data["status"] = "pending"
        return data


ACTIVITY_LIBRARY: tuple[WellnessActivity, ...] = (
    # Ultra-gentle / Low energy (2-5 min)
    WellnessActivity(
        id="breath_446",
        title="Thở chậm 4-4-6 để dịu nhịp tim",
        category="breathing",
        duration_minutes=3,
        energy_required="low",
        intensity="ultra_gentle",
        needs_tags=("calm_mind", "sleep_rest", "emotional_clarity"),
        short_description="Hít vào 4 giây, giữ nhẹ 4 giây, thở ra chậm 6 giây trong 4–6 nhịp.",
        guide_steps=(
            "Ngồi hoặc nằm ở tư thế bạn thấy thoải mái nhất.",
            "Hít vào nhẹ qua mũi trong 4 giây, giữ 4 giây, rồi thở ra thật êm trong 6 giây.",
            "Lặp lại 4–6 nhịp, không cần ép hơi thở phải hoàn hảo.",
        ),
    ),
    WellnessActivity(
        id="grounding_54321",
        title="Neo cảm giác 5-4-3-2-1",
        category="grounding",
        duration_minutes=4,
        energy_required="low",
        intensity="ultra_gentle",
        needs_tags=("calm_mind", "emotional_clarity"),
        short_description="Đưa tâm trí trở về hiện tại bằng 5 giác quan xung quanh bạn.",
        guide_steps=(
            "Nhìn quanh và gọi thầm 5 vật bạn thấy rõ nhất.",
            "Cảm nhận 4 điểm tiếp xúc (bàn chân trên sàn, lưng tựa ghế...).",
            "Lắng nghe 3 âm thanh, 2 mùi hương và 1 điều dịu nhẹ lúc này.",
        ),
    ),
    WellnessActivity(
        id="warm_water_pause",
        title="Uống một ngụm nước ấm và thả lỏng vai",
        category="rest_social",
        duration_minutes=3,
        energy_required="low",
        intensity="ultra_gentle",
        needs_tags=("sleep_rest", "daily_rhythm", "calm_mind"),
        short_description="Tạm rời màn hình 3 phút, uống nước ấm và hạ vai xuống.",
        guide_steps=(
            "Rót một ly nước ấm hoặc trà thảo mộc không caffeine.",
            "Uống chậm từng ngụm, thả lỏng hàm và hai vai.",
            "Cho phép mình không làm gì thêm trong 2–3 phút này.",
        ),
    ),
    WellnessActivity(
        id="body_scan_micro",
        title="Thư giãn nhanh từ trán xuống bàn chân",
        category="grounding",
        duration_minutes=5,
        energy_required="low",
        intensity="ultra_gentle",
        needs_tags=("sleep_rest", "calm_mind"),
        short_description="Nhận biết vùng cơ đang căng và thả lỏng nhẹ nhàng từng phần.",
        guide_steps=(
            "Nhắm mắt nhẹ hoặc nhìn xuống một điểm cố định.",
            "Thả lỏng trán, hàm, cổ, vai và hai bàn tay.",
            "Ghi nhận cơ thể đang được nâng đỡ bởi ghế hoặc giường.",
        ),
    ),
    WellnessActivity(
        id="one_line_checkin",
        title="Ghi 1 câu đặt tên cảm xúc hôm nay",
        category="reflection",
        duration_minutes=3,
        energy_required="low",
        intensity="ultra_gentle",
        needs_tags=("emotional_clarity", "daily_rhythm"),
        short_description="Chỉ cần 1 câu ngắn mô tả cảm giác thật của bạn lúc này, không phán xét.",
        guide_steps=(
            "Hoàn thành câu: 'Lúc này mình đang thấy... và điều mình cần nhất là...'",
            "Không cần phân tích dài hay tìm lời giải ngay lập tức.",
        ),
    ),
    # Gentle / Low-to-Medium energy (5-10 min)
    WellnessActivity(
        id="screen_off_winddown",
        title="Tắt thông báo & giảm ánh sáng 10 phút trước khi nghỉ",
        category="rest_social",
        duration_minutes=10,
        energy_required="low",
        intensity="gentle",
        needs_tags=("sleep_rest", "daily_rhythm"),
        short_description="Tạo vùng đệm yên tĩnh giúp hệ thần kinh dễ hạ nhiệt hơn.",
        guide_steps=(
            "Bật chế độ Không làm phiền trong 10 phút.",
            "Giảm độ sáng phòng và chọn một hoạt động êm dịu (nghe nhạc nhẹ, đọc vài trang sách).",
        ),
    ),
    WellnessActivity(
        id="neck_shoulder_stretch",
        title="Giãn cổ, vai và lưng nhẹ nhàng tại chỗ",
        category="gentle_movement",
        duration_minutes=5,
        energy_required="low",
        intensity="gentle",
        needs_tags=("daily_rhythm", "calm_mind"),
        short_description="Giải phóng căng cơ tích tụ sau nhiều giờ ngồi hoặc căng thẳng.",
        guide_steps=(
            "Xoay nhẹ vai ra sau 5 vòng chậm rãi.",
            "Nghiêng đầu sang trái và phải, mỗi bên giữ 15 giây thật êm.",
            "Vươn hai tay lên cao rồi thở ra hạ xuống.",
        ),
    ),
    WellnessActivity(
        id="brain_dump_paper",
        title="Viết xả suy nghĩ ra giấy trong 7 phút",
        category="reflection",
        duration_minutes=7,
        energy_required="medium",
        intensity="gentle",
        needs_tags=("emotional_clarity", "calm_mind"),
        short_description="Đưa những điều đang xoay vòng trong đầu ra ngoài để đầu óc nhẹ hơn.",
        guide_steps=(
            "Viết tự do mọi suy nghĩ đang chiếm tâm trí bạn, không cần đúng ngữ pháp.",
            "Khoanh tròn duy nhất 1 việc nhỏ có thể xử lý sau, phần còn lại tạm gác lại.",
        ),
    ),
    WellnessActivity(
        id="kind_message_friend",
        title="Nhắn một lời hỏi thăm ngắn cho người bạn tin cậy",
        category="rest_social",
        duration_minutes=5,
        energy_required="medium",
        intensity="gentle",
        needs_tags=("social_connection", "emotional_clarity"),
        short_description="Duy trì một kết nối ấm áp, nhỏ gọn mà không cần nói chuyện quá dài.",
        guide_steps=(
            "Chọn một người khiến bạn thấy an toàn và thoải mái.",
            "Gửi một tin nhắn ngắn hỏi thăm hoặc chia sẻ một chi tiết nhỏ trong ngày.",
        ),
    ),
    WellnessActivity(
        id="gratitude_two_things",
        title="Ghi nhận 2 điều nhỏ đã nâng đỡ mình hôm nay",
        category="reflection",
        duration_minutes=5,
        energy_required="medium",
        intensity="gentle",
        needs_tags=("emotional_clarity", "daily_rhythm"),
        short_description="Nhìn lại hai khoảnh khắc nhỏ có ích (một bữa ăn ấm, một chút nắng, việc đã cố gắng).",
        guide_steps=(
            "Ghi lại 2 điều rất nhỏ mà bạn trân trọng hoặc tự thấy mình đã cố gắng hôm nay.",
            "Không cần ép phải thấy tích cực nếu hôm nay quá mệt — ghi nhận sự kiên trì là đủ.",
        ),
    ),
    # Moderate / Medium-to-High energy (10-20 min)
    WellnessActivity(
        id="mindful_walk_10",
        title="Đi bộ chậm 10 phút hít thở không khí ngoài trời",
        category="gentle_movement",
        duration_minutes=10,
        energy_required="medium",
        intensity="moderate",
        needs_tags=("daily_rhythm", "calm_mind", "sleep_rest"),
        short_description="Bước chậm, quan sát ánh sáng, cây cối và nhịp bước chân.",
        guide_steps=(
            "Đi bộ quanh khu vực an toàn gần nhà hoặc trong công viên 10 phút.",
            "Đặt điện thoại trong túi, cảm nhận nhịp thở và không khí xung quanh.",
        ),
    ),
    WellnessActivity(
        id="sunlight_morning_reset",
        title="Đón ánh sáng tự nhiên 10 phút để ổn định nhịp sinh học",
        category="daily_rhythm" if False else "rest_social",
        duration_minutes=10,
        energy_required="medium",
        intensity="gentle",
        needs_tags=("sleep_rest", "daily_rhythm"),
        short_description="Ngồi gần cửa sổ hoặc ban công để cơ thể nhận tín hiệu nhịp ngày–đêm.",
        guide_steps=(
            "Mở rèm cửa hoặc ra ban công khoảng 10 phút vào buổi sáng/chiều nhẹ.",
            "Kết hợp hít thở đều và uống một ly nước lọc.",
        ),
    ),
    WellnessActivity(
        id="priority_one_small_step",
        title="Chọn 1 việc nhỏ vừa sức (15 phút) rồi nghỉ",
        category="reflection",
        duration_minutes=15,
        energy_required="high",
        intensity="moderate",
        needs_tags=("daily_rhythm", "emotional_clarity"),
        short_description="Chia nhỏ một việc đang gây áp lực thành một bước 15 phút dễ bắt đầu.",
        guide_steps=(
            "Chọn 1 đầu việc duy nhất và đặt hẹn giờ 15 phút.",
            "Khi hết giờ, dừng lại ghi nhận nỗ lực dù hoàn thành bao nhiêu phần trăm.",
        ),
    ),
    WellnessActivity(
        id="nature_sound_rest",
        title="Nghỉ mắt 10 phút cùng âm thanh thiên nhiên",
        category="grounding",
        duration_minutes=10,
        energy_required="low",
        intensity="ultra_gentle",
        needs_tags=("sleep_rest", "calm_mind"),
        short_description="Cho mắt và tâm trí nghỉ hoàn toàn với tiếng mưa hoặc tiếng rừng nhẹ.",
        guide_steps=(
            "Nằm hoặc tựa lưng thoải mái, mở âm thanh dịu nhẹ ở mức nhỏ.",
            "Không cần cố ngủ, chỉ cần cho cơ thể được nghỉ ngơi.",
        ),
    ),
    WellnessActivity(
        id="boundary_check",
        title="Đặt một ranh giới nhỏ để bảo vệ năng lượng tuần này",
        category="rest_social",
        duration_minutes=10,
        energy_required="medium",
        intensity="moderate",
        needs_tags=("social_connection", "daily_rhythm", "emotional_clarity"),
        short_description="Xác định một việc bạn có thể tạm hoãn hoặc nói 'để sau' khi quá tải.",
        guide_steps=(
            "Nhìn lại lịch trình hôm nay hoặc tuần này.",
            "Chọn 1 việc không thật sự khẩn cấp để giảm bớt áp lực cho bản thân.",
        ),
    ),
)

ACTIVITY_BY_ID: Dict[str, WellnessActivity] = {a.id: a for a in ACTIVITY_LIBRARY}


def list_library_dicts() -> List[Dict]:
    return [a.to_dict() for a in ACTIVITY_LIBRARY]


def select_activities_for_state(
    *,
    energy_level: int,
    available_minutes: int,
    needs: Sequence[str],
    exclude_ids: Sequence[str] = (),
    max_items: int = 3,
) -> List[Dict]:
    """Deterministically select 1-3 vetted activities matching user's energy, time & needs."""
    excluded = set(exclude_ids)
    allowed_energies = {"low"}
    if energy_level >= 3:
        allowed_energies.add("medium")
    if energy_level >= 4:
        allowed_energies.add("high")

    needs_set = set(needs or ("calm_mind", "daily_rhythm"))

    # Low energy -> gentle cap of 1-2 ultra-short activities
    target_count = 1 if energy_level <= 1 else (2 if energy_level == 2 or available_minutes <= 10 else max_items)

    candidates = [
        a for a in ACTIVITY_LIBRARY
        if a.id not in excluded
        and a.energy_required in allowed_energies
        and a.duration_minutes <= max(5, available_minutes)
    ]
    if not candidates:
        candidates = [a for a in ACTIVITY_LIBRARY if a.id not in excluded and a.energy_required == "low"]

    def _score(act: WellnessActivity) -> tuple[int, int, int]:
        tag_overlap = len(needs_set.intersection(act.needs_tags))
        gentle_bonus = 2 if (energy_level <= 2 and act.intensity == "ultra_gentle") else 0
        duration_fit = -abs(act.duration_minutes - min(available_minutes, 10))
        return (tag_overlap + gentle_bonus, duration_fit, -act.duration_minutes)

    ranked = sorted(candidates, key=_score, reverse=True)

    selected: List[Dict] = []
    used_categories: set[str] = set()
    total_time = 0
    for act in ranked:
        if len(selected) >= target_count:
            break
        if len(selected) > 0 and act.category in used_categories and len(ranked) > target_count:
            continue
        if len(selected) > 0 and total_time + act.duration_minutes > max(available_minutes, 10):
            continue
        selected.append(act.to_dict())
        used_categories.add(act.category)
        total_time += act.duration_minutes

    if not selected and ranked:
        selected.append(ranked[0].to_dict())

    return selected
