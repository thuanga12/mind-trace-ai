from typing import Dict, Any, List


class ScreeningService:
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
        # Check crisis signal: question 9 > 0 (by ID, order or standard key 'phq9_9')
        is_crisis_signal = answers.get("phq9_9", 0) > 0 or any(
            v > 0 for k, v in answers.items() if str(k).endswith("_9") or str(k).endswith("-9") or "252e1c97" in str(k)
        )

        if total_score >= 20:
            severity_level = "severe"
            severity_label_vi = "Mức độ nặng (Severe)"
            interpretation_vi = "Điểm số 20-27 cho thấy bạn đang đối diện với các triệu chứng trầm cảm nghiêm trọng. Tình trạng này ảnh hưởng đáng kể đến công việc, sinh hoạt và chất lượng cuộc sống."
            recommendations_vi = [
                "Khuyến nghị khẩn cấp: Bạn nên gặp trực tiếp bác sĩ chuyên khoa tâm thần hoặc chuyên gia tâm lý lâm sàng.",
                "Chia sẻ trung thực với một người thân đáng tin cậy để nhận được sự đồng hành.",
                "Nếu xuất hiện suy nghĩ tiêu cực hoặc làm hại bản thân, vui lòng gọi ngay đường dây khẩn cấp 1900 599 930.",
            ]
        elif total_score >= 15:
            severity_level = "moderately_severe"
            severity_label_vi = "Mức độ trung bình nặng (Moderately Severe)"
            interpretation_vi = "Điểm số 15-19 phản ánh các triệu chứng trầm cảm xuất hiện thường xuyên, có thể làm giảm khả năng tập trung và năng lượng hàng ngày."
            recommendations_vi = [
                "Nên tham vấn chuyên gia tâm lý có chứng chỉ (như liệu pháp CBT).",
                "Xem xét giảm tải bớt áp lực công việc trong 1-2 tuần tới.",
                "Duy trì thói quen ngủ và chế độ dinh dưỡng điều độ.",
            ]
        elif total_score >= 10:
            severity_level = "moderate"
            severity_label_vi = "Mức độ trung bình (Moderate)"
            interpretation_vi = "Điểm số 10-14 cho thấy bạn đang trải qua những xáo trộn cảm xúc đáng kể trong 2 tuần gần nhất."
            recommendations_vi = [
                "Cân nhắc một phiên tham vấn cùng chuyên gia tâm lý hoặc khai vấn (Coach).",
                "Ghi chép nhật ký cảm xúc mỗi ngày để nhận diện nguồn cơn gây căng thẳng.",
                "Tăng cường hoạt động thể chất nhẹ nhàng như đi bộ 20 phút mỗi ngày.",
            ]
        elif total_score >= 5:
            severity_level = "mild"
            severity_label_vi = "Mức độ nhẹ (Mild)"
            interpretation_vi = "Điểm số 5-9 cho thấy bạn có một số triệu chứng mệt mỏi hoặc chán nản nhẹ, thường gặp sau các đợt áp lực công việc."
            recommendations_vi = [
                "Dành thời gian nghỉ ngơi trọn vẹn vào cuối tuần.",
                "Thực hành bài tập thở sâu hoặc thiền định 10 phút mỗi ngày.",
                "Tiếp tục theo dõi cảm xúc và làm lại trắc nghiệm sau 2 tuần.",
            ]
        else:
            severity_level = "minimal"
            severity_label_vi = "Tối thiểu (Không có biểu hiện trầm cảm đáng kể)"
            interpretation_vi = "Điểm số 0-4 nằm trong phạm vi bình thường. Tâm trạng của bạn đang ở trạng thái cân bằng tốt."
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
            interpretation_vi = "Mức độ căng thẳng thần kinh và lo âu lan tỏa rất cao. Bạn thường xuyên ở trong trạng thái cảnh giác quá mức hoặc sợ hãi."
            recommendations_vi = [
                "Khuyến nghị thăm khám chuyên gia tâm lý hoặc bác sĩ chuyên khoa sức khỏe tâm thần.",
                "Tránh sử dụng các chất kích thích như cà phê, nước tăng lực.",
            ]
        elif total_score >= 10:
            severity_level = "moderate"
            severity_label_vi = "Lo âu mức độ trung bình"
            interpretation_vi = "Bạn gặp khó khăn trong việc kiểm soát cảm giác lo âu về nhiều sự việc trong cuộc sống."
            recommendations_vi = [
                "Áp dụng các kỹ thuật thư giãn cơ bắp hoặc thở cơ hoành (4-7-8).",
                "Tham vấn một chuyên gia tâm lý để học cách nhận diện các suy nghĩ gây lo âu méo mó.",
            ]
        elif total_score >= 5:
            severity_level = "mild"
            severity_label_vi = "Lo âu mức độ nhẹ"
            interpretation_vi = "Các biểu hiện hồi hộp, bồn chồn ở mức độ nhẹ và có thể tự điều hòa bằng lối sống."
            recommendations_vi = [
                "Sắp xếp thứ tự ưu tiên trong công việc để giảm cảm giác bị choáng ngợp.",
                "Dành ít nhất 15 phút tĩnh lặng trước khi đi ngủ, hạn chế tiếp xúc màn hình điện thoại.",
            ]
        else:
            severity_level = "minimal"
            severity_label_vi = "Tối thiểu (Không có lo âu đáng kể)"
            interpretation_vi = "Hệ thần kinh và tâm trạng của bạn đang ở trạng thái thư thái, ổn định."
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
        }

