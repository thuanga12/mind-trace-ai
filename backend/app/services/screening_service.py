import hashlib
import hmac
from typing import Dict, Any, List

from app.core.config import settings
from app.services.questionnaire_registry import (
    DASS21_STRESS_ITEM_IDS,
    STANDARD_SCREENING_DISCLAIMER_VI,
)


class ScreeningService:
    @staticmethod
    def generate_participant_code(user_id: str) -> str:
        """
        Generate deterministic pseudonymous participant code for research splits by person.
        Does not reveal user_id, email, name, birth_date, or address.
        """
        digest = hmac.new(
            settings.SECRET_KEY.encode("utf-8"),
            f"mindtrace-research-participant:{user_id}".encode("utf-8"),
            hashlib.sha256,
        ).hexdigest()
        return f"P-{digest[:12].upper()}"

    @staticmethod
    def evaluate_phq4(answers: Dict[str, int], safety_answer: int) -> Dict[str, Any]:
        """
        Tier 1 PHQ-4 scoring strictly by ID (PHQ2_1, PHQ2_2, GAD2_1, GAD2_2).
        Safety item (safety_answer) is evaluated separately and NEVER added to PHQ-4 score.
        - PHQ-2 >= 3 -> recommend PHQ-9
        - GAD-2 >= 3 -> recommend GAD-7
        - Both >= 3 -> recommend both PHQ-9 and GAD-7
        - Stress module is always offered independently.
        - safety_answer >= 1 -> immediate crisis/safety pause flag.
        """
        required_ids = ("PHQ2_1", "PHQ2_2", "GAD2_1", "GAD2_2")
        for key in required_ids:
            if key not in answers:
                raise ValueError(f"Thiếu câu trả lời bắt buộc: {key}")
            val = answers[key]
            if type(val) is not int or not (0 <= val <= 3):
                raise ValueError(f"Điểm câu {key} phải là số nguyên từ 0 đến 3.")

        if type(safety_answer) is not int or not (0 <= safety_answer <= 3):
            raise ValueError("Điểm câu hỏi an toàn phải là số nguyên từ 0 đến 3.")

        phq2_score = answers["PHQ2_1"] + answers["PHQ2_2"]
        gad2_score = answers["GAD2_1"] + answers["GAD2_2"]
        phq4_score = phq2_score + gad2_score

        recommend_phq9 = phq2_score >= 3
        recommend_gad7 = gad2_score >= 3
        is_crisis_signal = safety_answer >= 1

        if phq4_score >= 9:
            severity_level = "severe"
            severity_label_vi = "Mức độ nặng (PHQ-4: 9–12)"
            interpretation_vi = (
                "Điểm sàng lọc nhanh PHQ-4 ở mức nặng, cho thấy bạn đang chịu áp lực đáng kể về tâm trạng và/hoặc lo âu trong 2 tuần qua."
            )
        elif phq4_score >= 6:
            severity_level = "moderate"
            severity_label_vi = "Mức độ trung bình (PHQ-4: 6–8)"
            interpretation_vi = (
                "Điểm sàng lọc nhanh PHQ-4 ở mức trung bình. Bạn nên tiếp tục bài sàng lọc chuyên sâu Tầng 2 được đề xuất để nhìn rõ hơn."
            )
        elif phq4_score >= 3:
            severity_level = "mild"
            severity_label_vi = "Mức độ nhẹ (PHQ-4: 3–5)"
            interpretation_vi = (
                "Điểm sàng lọc nhanh PHQ-4 ở mức nhẹ. Hãy theo dõi cảm xúc và thực hiện thêm thang Tầng 2 nếu có mục đạt ngưỡng."
            )
        else:
            severity_level = "normal"
            severity_label_vi = "Bình thường / Tối thiểu (PHQ-4: 0–2)"
            interpretation_vi = (
                "Điểm sàng lọc nhanh PHQ-4 ở mức thấp trong 2 tuần qua. Bạn vẫn có thể tự nguyện tham gia Module Stress độc lập nếu muốn."
            )

        recommendations: List[str] = []
        if is_crisis_signal:
            recommendations.append(
                "Tạm dừng sàng lọc và liên hệ ngay người thân tin cậy, chuyên gia tâm lý hoặc tổng đài hỗ trợ 1900 599 930 / cấp cứu 115 nếu đang gặp nguy hiểm."
            )
        if recommend_phq9 and recommend_gad7:
            recommendations.append("Cả PHQ-2 (≥ 3) và GAD-2 (≥ 3) đều đạt ngưỡng: đề xuất thực hiện cả PHQ-9 và GAD-7 ở Tầng 2.")
        elif recommend_phq9:
            recommendations.append("PHQ-2 đạt ngưỡng (≥ 3): đề xuất thực hiện thang PHQ-9 ở Tầng 2 để đánh giá chi tiết hơn về khí sắc.")
        elif recommend_gad7:
            recommendations.append("GAD-2 đạt ngưỡng (≥ 3): đề xuất thực hiện thang GAD-7 ở Tầng 2 để đánh giá chi tiết hơn về lo âu.")
        else:
            recommendations.append("Chưa có thang con nào vượt ngưỡng Tầng 2. Bạn vẫn có thể theo dõi định kỳ hoặc trải nghiệm Module Stress độc lập.")

        return {
            "phq2_score": phq2_score,
            "gad2_score": gad2_score,
            "phq4_score": phq4_score,
            "score": phq4_score,
            "max_score": 12,
            "severity_level": severity_level,
            "severity_label_vi": severity_label_vi,
            "interpretation_vi": interpretation_vi,
            "recommendations_vi": recommendations,
            "recommend_phq9": recommend_phq9,
            "recommend_gad7": recommend_gad7,
            "offer_stress_module": True,
            "is_crisis_signal": is_crisis_signal,
            "show_safety_support": is_crisis_signal,
            "safety_answer": safety_answer,
            "disclaimer": STANDARD_SCREENING_DISCLAIMER_VI,
        }

    @staticmethod
    def evaluate_dass21_stress(answers: Dict[str, int]) -> Dict[str, Any]:
        """
        Rule-based DASS-21 Stress subscale scoring strictly from the 7 official Stress item IDs:
        DASS_01, DASS_06, DASS_08, DASS_11, DASS_12, DASS_14, DASS_18.
        - raw_score: sum of 7 items (0..21)
        - converted_score: raw_score * 2 (0..42)
        Severity bands (Lovibond & Lovibond, 1995 on 0-42 converted scale):
        0-14: normal
        15-18: mild
        19-25: moderate
        26-33: severe
        34-42: extremely_severe
        """
        missing = [k for k in DASS21_STRESS_ITEM_IDS if k not in answers]
        if missing:
            raise ValueError(f"Thiếu các mục bắt buộc của thang con Stress DASS-21: {missing}")

        stress_values: List[int] = []
        for item_id in DASS21_STRESS_ITEM_IDS:
            val = answers[item_id]
            if type(val) is not int or not (0 <= val <= 3):
                raise ValueError(f"Điểm mục {item_id} phải là số nguyên từ 0 đến 3.")
            stress_values.append(val)

        raw_score = sum(stress_values)
        converted_score = raw_score * 2

        if converted_score >= 34:
            severity_level = "extremely_severe"
            severity_label_vi = "Căng thẳng mức độ rất nặng (34–42)"
            interpretation_vi = (
                f"Điểm Stress thô là {raw_score}/21 (điểm quy đổi nhân đôi: {converted_score}/42), nằm ở mức căng thẳng rất nặng trong 1 tuần qua."
            )
            recommendations_vi = [
                "Khuyến nghị trao đổi sớm với chuyên gia tâm lý hoặc bác sĩ để được đánh giá và hỗ trợ phù hợp.",
                "Giảm tải áp lực tức thời, ưu tiên nghỉ ngơi và chia sẻ với người tin cậy.",
            ]
        elif converted_score >= 26:
            severity_level = "severe"
            severity_label_vi = "Căng thẳng mức độ nặng (26–33)"
            interpretation_vi = (
                f"Điểm Stress thô là {raw_score}/21 (điểm quy đổi nhân đôi: {converted_score}/42), phản ánh mức độ căng thẳng nặng trong 1 tuần qua."
            )
            recommendations_vi = [
                "Cân nhắc đặt lịch tham vấn cùng chuyên gia tâm lý để xây dựng kế hoạch quản trị căng thẳng.",
                "Rà soát lại khối lượng công việc và lịch nghỉ ngơi trong tuần tới.",
            ]
        elif converted_score >= 19:
            severity_level = "moderate"
            severity_label_vi = "Căng thẳng mức độ trung bình (19–25)"
            interpretation_vi = (
                f"Điểm Stress thô là {raw_score}/21 (điểm quy đổi nhân đôi: {converted_score}/42), cho thấy mức độ căng thẳng đáng chú ý trong 1 tuần qua."
            )
            recommendations_vi = [
                "Thực hành kỹ thuật thư giãn ngắn (hít thở chậm, đi bộ nhẹ) và theo dõi nguồn gây căng thẳng.",
                "Cân nhắc chia sẻ với người tin cậy hoặc chuyên gia nếu căng thẳng kéo dài.",
            ]
        elif converted_score >= 15:
            severity_level = "mild"
            severity_label_vi = "Căng thẳng mức độ nhẹ (15–18)"
            interpretation_vi = (
                f"Điểm Stress thô là {raw_score}/21 (điểm quy đổi nhân đôi: {converted_score}/42), phản ánh mức độ căng thẳng nhẹ trong 1 tuần qua."
            )
            recommendations_vi = [
                "Sắp xếp lại nhịp làm việc - nghỉ ngơi hợp lý và ngủ đủ giấc.",
                "Theo dõi lại cảm nhận căng thẳng sau 1–2 tuần.",
            ]
        else:
            severity_level = "normal"
            severity_label_vi = "Bình thường (0–14)"
            interpretation_vi = (
                f"Điểm Stress thô là {raw_score}/21 (điểm quy đổi nhân đôi: {converted_score}/42), nằm trong ngưỡng bình thường trong 1 tuần qua."
            )
            recommendations_vi = [
                "Tiếp tục duy trì thói quen sinh hoạt cân bằng và chăm sóc sức khỏe tinh thần hiện tại.",
            ]

        return {
            "raw_score": raw_score,
            "converted_score": converted_score,
            "score": converted_score,
            "max_score": 42,
            "severity_level": severity_level,
            "severity_label_vi": severity_label_vi,
            "interpretation_vi": interpretation_vi,
            "recommendations_vi": recommendations_vi,
            "reference_label": severity_level,
            "scoring_version": "DASS21-STRESS-X2",
            "is_crisis_signal": False,
            "disclaimer": STANDARD_SCREENING_DISCLAIMER_VI,
        }

    @staticmethod
    def evaluate_phq9(answers: Dict[str, int]) -> Dict[str, Any]:
        """
        Rule-based clinical scoring for PHQ-9 (0-27 total score):
        0-4: Minimal depression
        5-9: Mild depression
        10-14: Moderate depression
        15-19: Moderately severe depression
        20-27: Severe depression
        Item 9 > 0 triggers crisis signal.
        """
        total_score = sum(answers.values())
        is_crisis_signal = answers.get("phq9_9", 0) > 0 or any(
            v > 0 for k, v in answers.items() if str(k).endswith("_9") or str(k).endswith("-9") or "252e1c97" in str(k)
        )

        if total_score >= 20:
            severity_level = "severe"
            severity_label_vi = "Mức độ nặng (Severe)"
            interpretation_vi = "Điểm số 20-27 cho thấy bạn đang đối diện với các dấu hiệu trầm cảm ở mức nặng trong 2 tuần qua, có thể ảnh hưởng đáng kể đến sinh hoạt hàng ngày."
            recommendations_vi = [
                "Khuyến nghị trao đổi sớm với bác sĩ chuyên khoa tâm thần hoặc chuyên gia tâm lý lâm sàng.",
                "Chia sẻ trung thực với một người thân đáng tin cậy để nhận được sự đồng hành.",
                "Nếu xuất hiện suy nghĩ làm hại bản thân, vui lòng liên hệ đường dây nóng 1900 599 930 hoặc cấp cứu 115.",
            ]
        elif total_score >= 15:
            severity_level = "moderately_severe"
            severity_label_vi = "Mức độ trung bình nặng (Moderately Severe)"
            interpretation_vi = "Điểm số 15-19 phản ánh các dấu hiệu trầm cảm xuất hiện thường xuyên, có thể làm giảm khả năng tập trung và năng lượng hàng ngày."
            recommendations_vi = [
                "Nên tham vấn chuyên gia tâm lý để được hỗ trợ phù hợp.",
                "Xem xét giảm tải bớt áp lực công việc trong 1-2 tuần tới.",
                "Duy trì thói quen ngủ và chế độ dinh dưỡng điều độ.",
            ]
        elif total_score >= 10:
            severity_level = "moderate"
            severity_label_vi = "Mức độ trung bình (Moderate)"
            interpretation_vi = "Điểm số 10-14 cho thấy bạn đang trải qua những xáo trộn cảm xúc đáng chú ý trong 2 tuần gần nhất."
            recommendations_vi = [
                "Cân nhắc một phiên tham vấn cùng chuyên gia tâm lý.",
                "Ghi chép nhật ký cảm xúc mỗi ngày để nhận diện nguồn cơn gây căng thẳng.",
                "Tăng cường hoạt động thể chất nhẹ nhàng như đi bộ 20 phút mỗi ngày.",
            ]
        elif total_score >= 5:
            severity_level = "mild"
            severity_label_vi = "Mức độ nhẹ (Mild)"
            interpretation_vi = "Điểm số 5-9 cho thấy bạn có một số dấu hiệu mệt mỏi hoặc chán nản nhẹ trong 2 tuần qua."
            recommendations_vi = [
                "Dành thời gian nghỉ ngơi trọn vẹn vào cuối tuần.",
                "Thực hành bài tập thở sâu hoặc thư giãn 10 phút mỗi ngày.",
                "Tiếp tục theo dõi cảm xúc và làm lại bài sàng lọc sau 2 tuần.",
            ]
        else:
            severity_level = "minimal"
            severity_label_vi = "Tối thiểu (Không có biểu hiện trầm cảm đáng kể)"
            interpretation_vi = "Điểm số 0-4 nằm trong ngưỡng thấp. Tâm trạng của bạn đang tương đối ổn định trong 2 tuần qua."
            recommendations_vi = [
                "Duy trì lối sống lành mạnh và các mối quan hệ tích cực hiện tại.",
                "Tiếp tục lắng nghe và chăm sóc sức khỏe tinh thần hàng ngày.",
            ]

        return {
            "score": total_score,
            "max_score": 27,
            "severity_level": severity_level,
            "severity_label_vi": severity_label_vi,
            "interpretation_vi": interpretation_vi,
            "recommendations_vi": recommendations_vi,
            "is_crisis_signal": is_crisis_signal,
            "reference_label": severity_level,
            "disclaimer": STANDARD_SCREENING_DISCLAIMER_VI,
        }

    @staticmethod
    def evaluate_gad7(answers: Dict[str, int]) -> Dict[str, Any]:
        """
        Rule-based clinical scoring for GAD-7 (0-21 total score):
        0-4: Minimal anxiety
        5-9: Mild anxiety
        10-14: Moderate anxiety
        15-21: Severe anxiety
        """
        total_score = sum(answers.values())

        if total_score >= 15:
            severity_level = "severe"
            severity_label_vi = "Lo âu mức độ nặng"
            interpretation_vi = "Mức độ lo âu và căng thẳng thần kinh rất cao trong 2 tuần qua. Bạn thường xuyên ở trạng thái cảnh giác quá mức hoặc sợ hãi."
            recommendations_vi = [
                "Khuyến nghị thăm khám chuyên gia tâm lý hoặc bác sĩ chuyên khoa sức khỏe tâm thần.",
                "Hạn chế sử dụng các chất kích thích như cà phê, nước tăng lực.",
            ]
        elif total_score >= 10:
            severity_level = "moderate"
            severity_label_vi = "Lo âu mức độ trung bình"
            interpretation_vi = "Bạn gặp khó khăn trong việc kiểm soát cảm giác lo âu về nhiều sự việc trong cuộc sống."
            recommendations_vi = [
                "Áp dụng các kỹ thuật thư giãn cơ bắp hoặc thở chậm.",
                "Tham vấn một chuyên gia tâm lý để nhận diện các suy nghĩ gây lo âu.",
            ]
        elif total_score >= 5:
            severity_level = "mild"
            severity_label_vi = "Lo âu mức độ nhẹ"
            interpretation_vi = "Các biểu hiện hồi hộp, bồn chồn ở mức độ nhẹ trong 2 tuần qua."
            recommendations_vi = [
                "Sắp xếp thứ tự ưu tiên trong công việc để giảm cảm giác bị choáng ngợp.",
                "Dành ít nhất 15 phút tĩnh lặng trước khi đi ngủ, hạn chế màn hình điện thoại.",
            ]
        else:
            severity_level = "minimal"
            severity_label_vi = "Tối thiểu (Không có lo âu đáng kể)"
            interpretation_vi = "Trạng thái lo âu của bạn ở mức thấp và tương đối ổn định trong 2 tuần qua."
            recommendations_vi = [
                "Tiếp tục duy trì sự cân bằng lành mạnh hiện tại.",
            ]

        return {
            "score": total_score,
            "max_score": 21,
            "severity_level": severity_level,
            "severity_label_vi": severity_label_vi,
            "interpretation_vi": interpretation_vi,
            "recommendations_vi": recommendations_vi,
            "is_crisis_signal": False,
            "reference_label": severity_level,
            "disclaimer": STANDARD_SCREENING_DISCLAIMER_VI,
        }
