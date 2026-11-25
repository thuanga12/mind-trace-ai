import json
from typing import Any, Dict, List, Optional, Tuple
from fastapi import HTTPException, status
from app.core.config import settings

STANDARD_SCREENING_DISCLAIMER_VI = (
    "Kết quả chỉ có giá trị tham khảo và sàng lọc, không phải chẩn đoán y khoa "
    "và không thay thế thăm khám của bác sĩ hoặc chuyên gia tâm lý."
)

# Shared 0-3 frequency scale for PHQ-4, PHQ-9, GAD-7 (same 2-week recall window)
PHQ_GAD_OPTIONS_VI = [
    {"value": 0, "label": "Không bao giờ"},
    {"value": 1, "label": "Vài ngày"},
    {"value": 2, "label": "Hơn một nửa số ngày"},
    {"value": 3, "label": "Gần như mỗi ngày"},
]

# Standard 0-3 severity/frequency scale for DASS-21 (1-week recall window)
DASS21_OPTIONS_VI = [
    {"value": 0, "label": "Không đúng với tôi chút nào cả"},
    {"value": 1, "label": "Đúng với tôi phần nào, hoặc thỉnh thoảng mới đúng"},
    {"value": 2, "label": "Đúng với tôi phần nhiều, hoặc phần lớn thời gian là đúng"},
    {"value": 3, "label": "Hoàn toàn đúng với tôi, hoặc hầu hết thời gian là đúng"},
]

DASS21_STRESS_ITEM_IDS = (
    "DASS_01",
    "DASS_06",
    "DASS_08",
    "DASS_11",
    "DASS_12",
    "DASS_14",
    "DASS_18",
)

DASS21_ALL_ITEMS: List[Dict[str, Any]] = [
    {"id": "DASS_01", "original_item_id": "DASS21_ITEM_01", "order": 1, "subscale": "stress", "verification_mark": "✎", "text": "Tôi thấy khó mà thoải mái được (khó thư giãn/thả lỏng).", "subtext": "Mục thuộc thang con Stress (DASS-21 mục 1)."},
    {"id": "DASS_02", "original_item_id": "DASS21_ITEM_02", "order": 2, "subscale": "anxiety", "verification_mark": "✎", "text": "Tôi bị khô miệng.", "subtext": "Mục thuộc thang con Lo âu (DASS-21 mục 2)."},
    {"id": "DASS_03", "original_item_id": "DASS21_ITEM_03", "order": 3, "subscale": "depression", "verification_mark": "✎", "text": "Tôi dường như chẳng có chút cảm xúc tích cực nào.", "subtext": "Mục thuộc thang con Trầm cảm (DASS-21 mục 3)."},
    {"id": "DASS_04", "original_item_id": "DASS21_ITEM_04", "order": 4, "subscale": "anxiety", "verification_mark": "✎", "text": "Tôi bị rối loạn nhịp thở (thở gấp, khó thở dù không gắng sức thể chất).", "subtext": "Mục thuộc thang con Lo âu (DASS-21 mục 4)."},
    {"id": "DASS_05", "original_item_id": "DASS21_ITEM_05", "order": 5, "subscale": "depression", "verification_mark": "✎", "text": "Tôi thấy khó bắt tay vào công việc.", "subtext": "Mục thuộc thang con Trầm cảm (DASS-21 mục 5)."},
    {"id": "DASS_06", "original_item_id": "DASS21_ITEM_06", "order": 6, "subscale": "stress", "verification_mark": "✎", "text": "Tôi có xu hướng phản ứng thái quá với các tình huống.", "subtext": "Mục thuộc thang con Stress (DASS-21 mục 6)."},
    {"id": "DASS_07", "original_item_id": "DASS21_ITEM_07", "order": 7, "subscale": "anxiety", "verification_mark": "✎", "text": "Tôi bị run rẩy (ví dụ: ở tay).", "subtext": "Mục thuộc thang con Lo âu (DASS-21 mục 7)."},
    {"id": "DASS_08", "original_item_id": "DASS21_ITEM_08", "order": 8, "subscale": "stress", "verification_mark": "✎", "text": "Tôi cảm thấy mình tiêu tốn nhiều năng lượng vì căng thẳng thần kinh.", "subtext": "Mục thuộc thang con Stress (DASS-21 mục 8)."},
    {"id": "DASS_09", "original_item_id": "DASS21_ITEM_09", "order": 9, "subscale": "anxiety", "verification_mark": "✎", "text": "Tôi lo lắng về những tình huống có thể khiến mình hoảng loạn và tự làm bẽ mặt.", "subtext": "Mục thuộc thang con Lo âu (DASS-21 mục 9)."},
    {"id": "DASS_10", "original_item_id": "DASS21_ITEM_10", "order": 10, "subscale": "depression", "verification_mark": "✎", "text": "Tôi cảm thấy chẳng có gì để mong đợi phía trước.", "subtext": "Mục thuộc thang con Trầm cảm (DASS-21 mục 10)."},
    {"id": "DASS_11", "original_item_id": "DASS21_ITEM_11", "order": 11, "subscale": "stress", "verification_mark": "✎", "text": "Tôi thấy bản thân dễ bị kích động, bồn chồn.", "subtext": "Mục thuộc thang con Stress (DASS-21 mục 11)."},
    {"id": "DASS_12", "original_item_id": "DASS21_ITEM_12", "order": 12, "subscale": "stress", "verification_mark": "✎", "text": "Tôi thấy khó thư giãn, thả lỏng tinh thần.", "subtext": "Mục thuộc thang con Stress (DASS-21 mục 12)."},
    {"id": "DASS_13", "original_item_id": "DASS21_ITEM_13", "order": 13, "subscale": "depression", "verification_mark": "✎", "text": "Tôi cảm thấy chán nản và buồn bã.", "subtext": "Mục thuộc thang con Trầm cảm (DASS-21 mục 13)."},
    {"id": "DASS_14", "original_item_id": "DASS21_ITEM_14", "order": 14, "subscale": "stress", "verification_mark": "✎", "text": "Tôi không thể chịu đựng được bất cứ điều gì cản trở việc mình đang làm.", "subtext": "Mục thuộc thang con Stress (DASS-21 mục 14)."},
    {"id": "DASS_15", "original_item_id": "DASS21_ITEM_15", "order": 15, "subscale": "anxiety", "verification_mark": "✎", "text": "Tôi cảm thấy mình sắp hoảng loạn.", "subtext": "Mục thuộc thang con Lo âu (DASS-21 mục 15)."},
    {"id": "DASS_16", "original_item_id": "DASS21_ITEM_16", "order": 16, "subscale": "depression", "verification_mark": "✎", "text": "Tôi không thể thấy hào hứng với bất cứ điều gì.", "subtext": "Mục thuộc thang con Trầm cảm (DASS-21 mục 16)."},
    {"id": "DASS_17", "original_item_id": "DASS21_ITEM_17", "order": 17, "subscale": "depression", "verification_mark": "✎", "text": "Tôi cảm thấy bản thân không có nhiều giá trị.", "subtext": "Mục thuộc thang con Trầm cảm (DASS-21 mục 17)."},
    {"id": "DASS_18", "original_item_id": "DASS21_ITEM_18", "order": 18, "subscale": "stress", "verification_mark": "✎", "text": "Tôi cảm thấy mình khá nhạy cảm, dễ phật ý.", "subtext": "Mục thuộc thang con Stress (DASS-21 mục 18)."},
    {"id": "DASS_19", "original_item_id": "DASS21_ITEM_19", "order": 19, "subscale": "anxiety", "verification_mark": "✎", "text": "Tôi nhận thấy nhịp tim thay đổi dù không hoạt động thể chất (ví dụ: tim đập nhanh hoặc lỡ nhịp).", "subtext": "Mục thuộc thang con Lo âu (DASS-21 mục 19)."},
    {"id": "DASS_20", "original_item_id": "DASS21_ITEM_20", "order": 20, "subscale": "anxiety", "verification_mark": "✎", "text": "Tôi cảm thấy sợ hãi mà không có lý do rõ ràng.", "subtext": "Mục thuộc thang con Lo âu (DASS-21 mục 20)."},
    {"id": "DASS_21", "original_item_id": "DASS21_ITEM_21", "order": 21, "subscale": "depression", "verification_mark": "✎", "text": "Tôi cảm thấy cuộc sống vô nghĩa.", "subtext": "Mục thuộc thang con Trầm cảm (DASS-21 mục 21)."},
]

QUESTIONNAIRE_REGISTRY: Dict[str, Dict[str, Any]] = {
    "PHQ-4": {
        "id": "q_phq4",
        "code": "PHQ-4",
        "tier": 1,
        "version": "PHQ4-VI-DRAFT-1",
        "scoring_version": "PHQ4-SPLIT-PHQ2-GAD2-V1",
        "language": "vi",
        "translation_source": "Bản nháp tiếng Việt nội bộ (tham chiếu PHQ-4 / PHQ Screeners, Pfizer) — chưa đối chiếu từng từ với bản PDF tiếng Việt chính thức.",
        "translation_key": "MINDTRACE-PHQ-GAD-VI-DRAFT-1",
        "research_source": "Kroenke, K., Spitzer, R. L., Williams, J. B. W., & Löwe, B. (2009). An ultra-brief screening scale for anxiety and depression: the PHQ-4. Psychosomatics, 50(6), 613-621.",
        "recall_period": "2 tuần qua",
        "recall_period_code": "last_14_days",
        "verification_status": "draft",
        "verification_label_vi": "✎ Bản nháp (chưa đối chiếu nguyên văn nguồn dịch chính thức)",
        "is_draft": True,
        "title": "Sàng lọc nhanh Tầng 1 — PHQ-4 & Kiểm tra An toàn",
        "description": "Gồm 4 câu sàng lọc nhanh trầm cảm (PHQ-2) và lo âu (GAD-2) trong 2 tuần qua, kèm 1 câu hỏi an toàn tách riêng (không cộng vào điểm PHQ-4).",
        "disclaimer": STANDARD_SCREENING_DISCLAIMER_VI,
        "estimated_minutes": 1,
        "questions_count": 4,
        "options": PHQ_GAD_OPTIONS_VI,
        "questions": [
            {
                "id": "PHQ2_1",
                "original_item_id": "PHQ9_ITEM_1",
                "subscale": "PHQ-2",
                "order": 1,
                "verification_mark": "✎",
                "included_in_total_score": True,
                "is_safety_item": False,
                "text": "Ít có hứng thú hoặc không tìm thấy niềm vui trong công việc hay các hoạt động hàng ngày?",
                "subtext": "Cảm giác chán nản, không muốn bắt đầu việc gì ngay cả những sở thích trước đây.",
            },
            {
                "id": "PHQ2_2",
                "original_item_id": "PHQ9_ITEM_2",
                "subscale": "PHQ-2",
                "order": 2,
                "verification_mark": "✎",
                "included_in_total_score": True,
                "is_safety_item": False,
                "text": "Cảm thấy buồn bã, chán nản, ủ rũ hoặc tuyệt vọng?",
                "subtext": "Tâm trạng tiêu cực kéo dài trong ngày.",
            },
            {
                "id": "GAD2_1",
                "original_item_id": "GAD7_ITEM_1",
                "subscale": "GAD-2",
                "order": 3,
                "verification_mark": "✎",
                "included_in_total_score": True,
                "is_safety_item": False,
                "text": "Cảm thấy bồn chồn, căng thẳng, lo lắng hay đang đứng ngồi không yên?",
                "subtext": None,
            },
            {
                "id": "GAD2_2",
                "original_item_id": "GAD7_ITEM_2",
                "subscale": "GAD-2",
                "order": 4,
                "verification_mark": "✎",
                "included_in_total_score": True,
                "is_safety_item": False,
                "text": "Không thể ngừng hoặc kiểm soát cảm giác lo âu?",
                "subtext": None,
            },
        ],
        "safety_question": {
            "id": "SAFETY_1",
            "original_item_id": "PHQ9_ITEM_9",
            "subscale": "SAFETY",
            "order": 5,
            "verification_mark": "✎",
            "included_in_total_score": False,
            "is_safety_item": True,
            "text": "Có suy nghĩ rằng mình thà chết đi hoặc tự làm tổn thương bản thân?",
            "subtext": "Câu hỏi an toàn riêng (KHÔNG cộng vào tổng điểm PHQ-4). Nếu chọn từ 1 trở lên, bài làm sẽ tạm dừng để hiển thị hỗ trợ ngay.",
        },
    },
    "PHQ-9": {
        "id": "q_phq9",
        "code": "PHQ-9",
        "tier": 2,
        "version": "PHQ9-VI-DRAFT-1",
        "scoring_version": "PHQ9-SUM-0-27-V1",
        "language": "vi",
        "translation_source": "Bản nháp tiếng Việt nội bộ (tham chiếu PHQ-9 / PHQ Screeners, Pfizer) — chưa đối chiếu từng từ với bản PDF tiếng Việt chính thức.",
        "translation_key": "MINDTRACE-PHQ-GAD-VI-DRAFT-1",
        "research_source": "Kroenke, K., Spitzer, R. L., & Williams, J. B. W. (2001). The PHQ-9: validity of a brief depression severity measure. Journal of General Internal Medicine, 16(9), 606-613.",
        "recall_period": "2 tuần qua",
        "recall_period_code": "last_14_days",
        "verification_status": "draft",
        "verification_label_vi": "✎ Bản nháp (chưa đối chiếu nguyên văn nguồn dịch chính thức)",
        "is_draft": True,
        "title": "Sàng lọc Trầm cảm Tầng 2 — PHQ-9 (Patient Health Questionnaire-9)",
        "description": "Thang đo 9 câu hỏi nhận diện mức độ các dấu hiệu trầm cảm trong 2 tuần qua (được đề xuất khi PHQ-2 ≥ 3 ở Tầng 1, hoặc làm trực tiếp).",
        "disclaimer": STANDARD_SCREENING_DISCLAIMER_VI,
        "estimated_minutes": 3,
        "questions_count": 9,
        "options": PHQ_GAD_OPTIONS_VI,
        "questions": [
            {
                "id": "phq9_1",
                "original_item_id": "PHQ9_ITEM_1",
                "order": 1,
                "verification_mark": "✎",
                "reusable_from": "PHQ2_1",
                "text": "Ít có hứng thú hoặc không tìm thấy niềm vui trong công việc hay các hoạt động hàng ngày?",
                "subtext": "Cảm giác chán nản, không muốn bắt đầu việc gì ngay cả những sở thích trước đây.",
            },
            {
                "id": "phq9_2",
                "original_item_id": "PHQ9_ITEM_2",
                "order": 2,
                "verification_mark": "✎",
                "reusable_from": "PHQ2_2",
                "text": "Cảm thấy buồn bã, chán nản, ủ rũ hoặc tuyệt vọng?",
                "subtext": "Tâm trạng tiêu cực kéo dài trong ngày.",
            },
            {
                "id": "phq9_3",
                "original_item_id": "PHQ9_ITEM_3",
                "order": 3,
                "verification_mark": "✎",
                "text": "Khó đi vào giấc ngủ, giấc ngủ chập chờn hoặc ngủ quá nhiều?",
                "subtext": "Thức giấc lúc nửa đêm khó ngủ lại hoặc không muốn rời khỏi giường.",
            },
            {
                "id": "phq9_4",
                "original_item_id": "PHQ9_ITEM_4",
                "order": 4,
                "verification_mark": "✎",
                "text": "Cảm thấy mệt mỏi, kiệt sức hoặc thiếu hụt năng lượng?",
                "subtext": "Ngay cả các hoạt động đơn giản thường ngày cũng thấy nặng nề.",
            },
            {
                "id": "phq9_5",
                "original_item_id": "PHQ9_ITEM_5",
                "order": 5,
                "verification_mark": "✎",
                "text": "Ăn không ngon miệng hoặc ăn quá nhiều?",
                "subtext": "Thay đổi đáng kể thói quen ăn uống và cảm giác thèm ăn.",
            },
            {
                "id": "phq9_6",
                "original_item_id": "PHQ9_ITEM_6",
                "order": 6,
                "verification_mark": "✎",
                "text": "Cảm thấy tồi tệ về bản thân – thấy mình thất bại hoặc làm gia đình thất vọng?",
                "subtext": "Tự trách bản thân quá mức.",
            },
            {
                "id": "phq9_7",
                "original_item_id": "PHQ9_ITEM_7",
                "order": 7,
                "verification_mark": "✎",
                "text": "Khó tập trung vào những việc như đọc báo, làm việc hoặc xem TV?",
                "subtext": "Đãng trí hoặc suy nghĩ bị phân tán liên tục.",
            },
            {
                "id": "phq9_8",
                "original_item_id": "PHQ9_ITEM_8",
                "order": 8,
                "verification_mark": "✎",
                "text": "Di chuyển hoặc nói năng chậm chạp đến mức người khác nhận thấy; hoặc ngược lại bồn chồn đứng ngồi không yên?",
                "subtext": "Biểu hiện vận động tâm thần bị chậm lại hoặc kích động bồn chồn.",
            },
            {
                "id": "phq9_9",
                "original_item_id": "PHQ9_ITEM_9",
                "order": 9,
                "verification_mark": "✎",
                "reusable_from": "SAFETY_1",
                "is_safety_item": True,
                "text": "Có suy nghĩ rằng mình thà chết đi hoặc tự làm tổn thương bản thân?",
                "subtext": "Nếu chọn từ 1 trở lên, hệ thống sẽ tạm dừng bài làm và hiển thị hỗ trợ khẩn cấp ngay.",
            },
        ],
    },
    "GAD-7": {
        "id": "q_gad7",
        "code": "GAD-7",
        "tier": 2,
        "version": "GAD7-VI-DRAFT-1",
        "scoring_version": "GAD7-SUM-0-21-V1",
        "language": "vi",
        "translation_source": "Bản nháp tiếng Việt nội bộ (tham chiếu GAD-7 / PHQ Screeners, Pfizer) — chưa đối chiếu từng từ với bản PDF tiếng Việt chính thức.",
        "translation_key": "MINDTRACE-PHQ-GAD-VI-DRAFT-1",
        "research_source": "Spitzer, R. L., Kroenke, K., Williams, J. B. W., & Löwe, B. (2006). A brief measure for assessing generalized anxiety disorder: the GAD-7. Archives of Internal Medicine, 166(10), 1092-1097.",
        "recall_period": "2 tuần qua",
        "recall_period_code": "last_14_days",
        "verification_status": "draft",
        "verification_label_vi": "✎ Bản nháp (chưa đối chiếu nguyên văn nguồn dịch chính thức)",
        "is_draft": True,
        "title": "Sàng lọc Lo âu Tầng 2 — GAD-7 (Generalized Anxiety Disorder-7)",
        "description": "Thang đo 7 câu hỏi sàng lọc mức độ lo âu lan tỏa trong 2 tuần gần nhất (được đề xuất khi GAD-2 ≥ 3 ở Tầng 1, hoặc làm trực tiếp).",
        "disclaimer": STANDARD_SCREENING_DISCLAIMER_VI,
        "estimated_minutes": 2,
        "questions_count": 7,
        "options": PHQ_GAD_OPTIONS_VI,
        "questions": [
            {"id": "gad7_1", "original_item_id": "GAD7_ITEM_1", "order": 1, "verification_mark": "✎", "reusable_from": "GAD2_1", "text": "Cảm thấy bồn chồn, căng thẳng, lo lắng hay đang đứng ngồi không yên?", "subtext": None},
            {"id": "gad7_2", "original_item_id": "GAD7_ITEM_2", "order": 2, "verification_mark": "✎", "reusable_from": "GAD2_2", "text": "Không thể ngừng hoặc kiểm soát cảm giác lo âu?", "subtext": None},
            {"id": "gad7_3", "original_item_id": "GAD7_ITEM_3", "order": 3, "verification_mark": "✎", "text": "Lo lắng quá nhiều về các sự việc khác nhau?", "subtext": None},
            {"id": "gad7_4", "original_item_id": "GAD7_ITEM_4", "order": 4, "verification_mark": "✎", "text": "Gặp khó khăn trong việc thư giãn, thả lỏng cơ thể?", "subtext": None},
            {"id": "gad7_5", "original_item_id": "GAD7_ITEM_5", "order": 5, "verification_mark": "✎", "text": "Bồn chồn đến mức khó ngồi yên một chỗ?", "subtext": None},
            {"id": "gad7_6", "original_item_id": "GAD7_ITEM_6", "order": 6, "verification_mark": "✎", "text": "Dễ bị bực bội, khó chịu hoặc cáu gắt?", "subtext": None},
            {"id": "gad7_7", "original_item_id": "GAD7_ITEM_7", "order": 7, "verification_mark": "✎", "text": "Cảm thấy sợ hãi như thể có điều tồi tệ sắp xảy ra?", "subtext": None},
        ],
    },
    "DASS21-STRESS": {
        "id": "q_dass21_stress",
        "code": "DASS21-STRESS",
        "tier": 2,
        "is_independent_module": True,
        "version": "DASS21-VI-DRAFT-1",
        "scoring_version": "DASS21-STRESS-X2",
        "language": "vi",
        "translation_source": "Bản nháp tiếng Việt cấu hình đủ 21 mục DASS-21 (tham chiếu Lovibond & Lovibond, 1995; Tran et al., 2013) — chưa đối chiếu nguyên văn bản dịch chuẩn hóa; giữ ở chế độ bản nháp (pilot).",
        "translation_key": "MINDTRACE-DASS21-VI-DRAFT-1",
        "research_source": "Lovibond, S. H., & Lovibond, P. F. (1995). Manual for the Depression Anxiety Stress Scales (2nd ed.). Psychology Foundation of Australia; Tran, T. D., Tran, T., & Fisher, J. (2013). BMC Psychiatry, 13, 24.",
        "recall_period": "1 tuần qua",
        "recall_period_code": "last_7_days",
        "verification_status": "draft",
        "verification_label_vi": "✎ Bản nháp Pilot (chưa đối chiếu nguyên văn bản dịch chuẩn hóa)",
        "is_draft": True,
        "title": "Module Stress Độc lập (Pilot) — Thang con Stress của DASS-21",
        "description": "Cấu hình đủ 21 mục DASS-21 theo 1 tuần qua; backend tính điểm Stress chuẩn từ đúng 7 mục Stress (1, 6, 8, 11, 12, 14, 18) rồi nhân đôi (0–42). Mở độc lập và tự nguyện cho cả người có điểm Tầng 1 thấp và cao.",
        "disclaimer": STANDARD_SCREENING_DISCLAIMER_VI,
        "estimated_minutes": 4,
        "questions_count": 7,
        "full_instrument_questions_count": 21,
        "stress_item_ids": list(DASS21_STRESS_ITEM_IDS),
        "options": DASS21_OPTIONS_VI,
        "questions": [item for item in DASS21_ALL_ITEMS if item["subscale"] == "stress"],
        "full_dass21_questions": DASS21_ALL_ITEMS,
    },
}


def get_verified_emergency_contacts() -> Dict[str, str]:
    """Return only verified emergency/support contacts from server configuration."""
    return {
        "hotline_name": "Đường dây nóng hỗ trợ tâm lý Ngày Mai",
        "hotline_phone": settings.CRISIS_HOTLINE_PHONE,
        "emergency_name": "Cấp cứu Y tế Quốc gia",
        "emergency_phone": settings.EMERGENCY_AMBULANCE_PHONE,
        "trusted_support_note": "Khuyến khích chia sẻ ngay với người thân, bạn bè đáng tin cậy hoặc liên hệ chuyên gia tâm lý / bác sĩ.",
        "immediate_danger_note": "Nếu bạn đang gặp nguy hiểm ngay lúc này, hãy gọi ngay cấp cứu y tế 115 hoặc đến cơ sở cấp cứu gần nhất.",
    }


def can_reuse_answer(
    source_code: str,
    source_item_id: str,
    target_code: str,
    target_item_id: str,
    same_session: bool,
) -> bool:
    """
    Allow reusing an answer ONLY when:
    1. Same active session
    2. Matching original_item_id
    3. Matching translation_key AND identical item text
    4. Matching response scale options
    5. Matching recall_period_code
    """
    if not same_session:
        return False

    src_q = QUESTIONNAIRE_REGISTRY.get(source_code)
    tgt_q = QUESTIONNAIRE_REGISTRY.get(target_code)
    if not src_q or not tgt_q:
        return False

    if src_q.get("recall_period_code") != tgt_q.get("recall_period_code"):
        return False
    if src_q.get("translation_key") != tgt_q.get("translation_key"):
        return False
    if src_q.get("options") != tgt_q.get("options"):
        return False

    src_items = list(src_q.get("questions", []))
    if src_q.get("safety_question"):
        src_items.append(src_q["safety_question"])
    tgt_items = list(tgt_q.get("questions", []))

    src_item = next((i for i in src_items if i["id"] == source_item_id), None)
    tgt_item = next((i for i in tgt_items if i["id"] == target_item_id), None)
    if not src_item or not tgt_item:
        return False

    return (
        src_item.get("original_item_id") == tgt_item.get("original_item_id")
        and src_item.get("text") == tgt_item.get("text")
    )


def compute_reusable_tier2_answers(
    tier1_answers: Dict[str, int],
    safety_answer: int,
    same_session: bool = True,
) -> Dict[str, Dict[str, int]]:
    """Return eligible prefill maps for PHQ-9 and GAD-7 strictly obeying reuse criteria."""
    reusable: Dict[str, Dict[str, int]] = {"PHQ-9": {}, "GAD-7": {}}
    if not same_session:
        return reusable

    mapping_phq9 = [("PHQ2_1", "phq9_1"), ("PHQ2_2", "phq9_2")]
    for src_id, tgt_id in mapping_phq9:
        if src_id in tier1_answers and can_reuse_answer("PHQ-4", src_id, "PHQ-9", tgt_id, True):
            reusable["PHQ-9"][tgt_id] = tier1_answers[src_id]

    if safety_answer == 0 and can_reuse_answer("PHQ-4", "SAFETY_1", "PHQ-9", "phq9_9", True):
        reusable["PHQ-9"]["phq9_9"] = 0

    mapping_gad7 = [("GAD2_1", "gad7_1"), ("GAD2_2", "gad7_2")]
    for src_id, tgt_id in mapping_gad7:
        if src_id in tier1_answers and can_reuse_answer("PHQ-4", src_id, "GAD-7", tgt_id, True):
            reusable["GAD-7"][tgt_id] = tier1_answers[src_id]

    return reusable


def parse_json_rejecting_duplicates(raw_bytes: bytes) -> Any:
    """Parse JSON body and raise HTTP 400 if any JSON object contains duplicate keys."""
    if not raw_bytes:
        return {}

    def _no_duplicate_pairs(pairs: List[Tuple[str, Any]]) -> Dict[str, Any]:
        result: Dict[str, Any] = {}
        duplicates: List[str] = []
        for k, v in pairs:
            if k in result:
                duplicates.append(k)
            result[k] = v
        if duplicates:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Phát hiện mã câu hỏi hoặc trường bị trùng lặp trong dữ liệu gửi lên: {sorted(set(duplicates))}",
            )
        return result

    try:
        return json.loads(raw_bytes.decode("utf-8"), object_pairs_hook=_no_duplicate_pairs)
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Dữ liệu JSON gửi lên không hợp lệ.",
        )
