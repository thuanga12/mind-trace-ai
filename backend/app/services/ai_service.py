import json
import logging
import re
from typing import Dict, Any, List, Optional
import httpx

from app.core.config import settings
from app.services.crisis_service import CrisisService

logger = logging.getLogger(__name__)


def _clean_json_text(text: str) -> str:
    """Strip markdown code fence blocks if returned by LLM."""
    text = text.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.IGNORECASE)
        text = re.sub(r"\s*```$", "", text)
    return text.strip()


class AIService:
    @classmethod
    def analyze_emotion(cls, text: str) -> Dict[str, Any]:
        """
        Analyze Vietnamese text for sentiment, emotions, topics, and stress signals.
        Uses external LLM if credentials are configured; otherwise uses explicitly labeled mock mode.
        """
        if settings.AI_PROVIDER != "mock":
            if not settings.AI_API_KEY:
                logger.warning("AI_PROVIDER được đặt nhưng AI_API_KEY còn trống trong backend/.env.")
                raise ValueError("AI_PROVIDER yêu cầu cấu hình AI_API_KEY trong file backend/.env.")

            try:
                result = cls._call_external_llm_for_analysis(text)
                result["is_mock"] = False
                return result
            except Exception as e:
                # Mask potential credentials from error string
                err_msg = str(e)
                if settings.AI_API_KEY and settings.AI_API_KEY in err_msg:
                    err_msg = err_msg.replace(settings.AI_API_KEY, "[REDACTED_API_KEY]")
                logger.error(f"External LLM call failed: {err_msg}")
                raise RuntimeError(f"Lỗi gọi dịch vụ AI ({settings.AI_PROVIDER}): {err_msg}")

        # Explicit Mock Mode
        return cls._generate_mock_analysis(text)

    @classmethod
    def chat_companion(
        cls, message: str, conversation_history: Optional[List[Dict[str, str]]] = None
    ) -> Dict[str, Any]:
        """
        Conversational chat for Mind Trace AI Companion with safety workflow.
        """
        # Step 1: Explicit Crisis Signal Detection
        is_crisis, contacts = CrisisService.detect_crisis_signal(message)
        if is_crisis:
            return {
                "reply": (
                    f"Mình nhận thấy bạn đang trải qua cảm giác vô cùng đau đớn và bế tắc. "
                    f"Xin hãy nhớ rằng tính mạng và sự hiện diện của bạn vô cùng quý giá. "
                    f"Mình là hệ thống AI hỗ trợ và không thể thay thế can thiệp y tế khẩn cấp.\n\n"
                    f"Xin vui lòng liên hệ ngay Đường dây nóng Hỗ trợ Tâm lý Ngày Mai: "
                    f"{contacts['phone']} hoặc Cấp cứu Y tế {contacts['emergency_phone']} "
                    f"để có người đồng hành trực tiếp cùng bạn lúc này."
                ),
                "is_crisis_signal": True,
                "emergency_contacts": contacts,
            }

        # Step 2: External LLM if configured
        if settings.AI_PROVIDER != "mock" and settings.AI_API_KEY:
            try:
                reply = cls._call_external_llm_for_chat(message, conversation_history)
                return {
                    "reply": reply,
                    "is_crisis_signal": False,
                }
            except Exception as e:
                logger.error(f"External LLM chat failed, using supportive fallback: {e}")

        # Step 3: Mock Empathetic Vietnamese Response
        reply = cls._generate_mock_chat_reply(message)
        return {
            "reply": reply,
            "is_crisis_signal": False,
        }

    @classmethod
    def _generate_mock_analysis(cls, text: str) -> Dict[str, Any]:
        text_lower = text.lower()

        is_negative = any(
            w in text_lower
            for w in ["mệt", "áp lực", "buồn", "chán", "lo", "sợ", "stress", "kiệt sức", "bất an"]
        )
        is_positive = any(
            w in text_lower
            for w in ["vui", "hạnh phúc", "bình yên", "thư giãn", "tốt", "biết ơn", "tuyệt vời"]
        )

        if is_negative:
            sentiment = "negative"
            emotions = [
                {"name": "Mệt mỏi & Buồn bã (Sadness/Fatigue)", "confidence": 0.82},
                {"name": "Lo âu & Căng thẳng (Anxiety)", "confidence": 0.71},
                {"name": "Quá tải (Overwhelmed)", "confidence": 0.65},
            ]
            topics = ["Áp lực công việc / Đời sống", "Thu mình xã hội"]
            stress_signals = ["Cảm giác áp lực kéo dài", "Mệt mỏi suy giảm năng lượng"]
            summary = "Nội dung phản ánh cảm giác kiệt sức và căng thẳng rõ rệt kèm xu hướng thu mình lại khỏi giao tiếp xã hội."
            supportive_response = (
                "Bạn có thể cân nhắc nghỉ ngơi ngắn hạn, giảm bớt kỳ vọng đối với bản thân hôm nay "
                "và chia sẻ với người đáng tin cậy. Nếu tình trạng kiệt sức kéo dài, đừng ngần ngại kết nối với chuyên gia tâm lý."
            )
        elif is_positive:
            sentiment = "positive"
            emotions = [
                {"name": "Thanh thản & Bình yên (Peace/Calm)", "confidence": 0.88},
                {"name": "Hào hứng & Lạc quan (Joy/Optimism)", "confidence": 0.75},
            ]
            topics = ["Chăm sóc bản thân", "Cân bằng cuộc sống"]
            stress_signals = []
            summary = "Nội dung phản ánh năng lượng tích cực, sự nhẹ nhõm và trạng thái hồi phục tinh thần tốt."
            supportive_response = (
                "Thật tuyệt vời khi bạn có những khoảnh khắc dịu êm này! Hãy ghi nhận và trân trọng cảm xúc này để tiếp thêm năng lượng cho tuần mới."
            )
        else:
            sentiment = "neutral"
            emotions = [
                {"name": "Bình ổn (Equanimity)", "confidence": 0.70},
                {"name": "Suy ngẫm (Reflective)", "confidence": 0.60},
            ]
            topics = ["Sinh hoạt thường ngày"]
            stress_signals = []
            summary = "Nội dung thể hiện dòng suy nghĩ và quan sát thường nhật ở trạng thái tương đối bình ổn."
            supportive_response = (
                "Cảm ơn bạn đã ghi lại suy nghĩ. Duy trì thói quen viết nhật ký sẽ giúp bạn thấu hiểu rõ hơn tiến trình nội tâm của chính mình."
            )

        return {
            "sentiment": sentiment,
            "emotions": emotions,
            "topics": topics,
            "stress_signals": stress_signals,
            "summary": summary,
            "supportive_response": supportive_response,
            "disclaimer": "LƯU Ý: Đây là phân tích xử lý ngôn ngữ tự nhiên (NLP) hỗ trợ nhận thức cảm xúc cá nhân, không phải chẩn đoán y khoa hay kết luận bệnh lý.",
            "is_mock": True,
        }

    @classmethod
    def _generate_mock_chat_reply(cls, message: str) -> str:
        msg_lower = message.lower()
        if any(w in msg_lower for w in ["mệt", "áp lực", "stress", "kiệt sức"]):
            return (
                "Mình rất thấu hiểu cảm giác kiệt sức bạn đang trải qua. Khi khối lượng công việc và trách nhiệm dồn dập, "
                "cơ thể và tâm trí chúng ta rất dễ phát tín hiệu quá tải. Hôm nay bạn đã có thời gian dành riêng cho một ly trà ấm, "
                "hoặc bước ra ngoài hít thở không khí trong lành 5 phút chưa?"
            )
        if any(w in msg_lower for w in ["lo", "sợ", "bồn chồn", "hồi hộp"]):
            return (
                "Cảm giác lo âu thường xuất hiện khi tâm trí chúng ta cố gắng dự đoán trước những điều chưa chắc đã xảy ra. "
                "Bạn có muốn thử cùng mình bài tập thở 4-4: Hít vào chậm trong 4 giây, giữ lại 4 giây và thở ra nhẹ nhàng trong 4 giây không?"
            )
        return (
            "Cảm ơn bạn đã tin tưởng chia sẻ cùng Mind Trace AI. Mình luôn ở đây để lắng nghe mà không phán xét bất kỳ điều gì. "
            "Có điều gì cụ thể hơn đang diễn ra mà bạn muốn kể thêm cùng mình không?"
        )

    @classmethod
    def _call_external_llm_for_analysis(cls, text: str) -> Dict[str, Any]:
        """Call external LLM API (Google Gemini or OpenAI) to extract structured psychological emotion insights."""
        provider = settings.AI_PROVIDER.lower().strip()
        system_prompt = (
            "Bạn là chuyên gia phân tích tâm lý ngôn ngữ học của Mind Trace AI. "
            "Hãy phân tích đoạn văn bản tiếng Việt của người dùng và trả về DUY NHẤT một chuỗi JSON chuẩn (không bọc code fence) theo cấu trúc:\n"
            "{\n"
            '  "sentiment": "positive" | "negative" | "neutral" | "mixed",\n'
            '  "emotions": [{"name": "tên cảm xúc tiếng Việt (kèm tiếng Anh)", "confidence": 0.85}],\n'
            '  "topics": ["chủ đề 1", "chủ đề 2"],\n'
            '  "stress_signals": ["tín hiệu căng thẳng nếu có"],\n'
            '  "summary": "Tóm tắt ngắn gọn 1-2 câu trạng thái tâm lý",\n'
            '  "supportive_response": "Lời động viên đồng cảm mang tính nâng đỡ tinh thần và gợi ý chăm sóc bản thân",\n'
            '  "disclaimer": "LƯU Ý: Đây là phân tích xử lý ngôn ngữ tự nhiên (NLP) hỗ trợ nhận thức cảm xúc cá nhân, KHÔNG PHẢI là chẩn đoán y khoa hay kết luận bệnh lý."\n'
            "}"
        )

        user_content = f"Văn bản cần phân tích:\n\"\"\"\n{text}\n\"\"\""

        if provider == "gemini":
            model = settings.AI_MODEL_NAME or "gemini-1.5-flash"
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
            payload = {
                "contents": [
                    {
                        "parts": [
                            {"text": f"{system_prompt}\n\n{user_content}"}
                        ]
                    }
                ],
                "generationConfig": {
                    "temperature": 0.2,
                    "responseMimeType": "application/json",
                },
            }
            with httpx.Client(timeout=25.0) as client:
                res = client.post(url, params={"key": settings.AI_API_KEY}, json=payload)
                res.raise_for_status()
                data = res.json()
                raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
                cleaned = _clean_json_text(raw_text)
                parsed = json.loads(cleaned)
                parsed["is_mock"] = False
                return parsed

        elif provider == "openai":
            model = settings.AI_MODEL_NAME or "gpt-4o-mini"
            url = "https://api.openai.com/v1/chat/completions"
            headers = {
                "Authorization": f"Bearer {settings.AI_API_KEY}",
                "Content-Type": "application/json",
            }
            payload = {
                "model": model,
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_content},
                ],
                "temperature": 0.2,
                "response_format": {"type": "json_object"},
            }
            with httpx.Client(timeout=25.0) as client:
                res = client.post(url, headers=headers, json=payload)
                res.raise_for_status()
                data = res.json()
                raw_text = data["choices"][0]["message"]["content"]
                cleaned = _clean_json_text(raw_text)
                parsed = json.loads(cleaned)
                parsed["is_mock"] = False
                return parsed

        else:
            raise ValueError(f"Nhà cung cấp AI_PROVIDER '{provider}' chưa được hỗ trợ. Hãy chọn 'gemini', 'openai' hoặc 'mock'.")

    @classmethod
    def _call_external_llm_for_chat(cls, message: str, history: Optional[List] = None) -> str:
        """Call external LLM for conversational companion response."""
        provider = settings.AI_PROVIDER.lower().strip()
        system_instruction = (
            "Bạn là Mind Trace AI Companion - người bạn đồng hành tinh thần thấu cảm, dịu dàng, lắng nghe không phán xét. "
            "Trả lời bằng tiếng Việt chân thành, ấm áp, có tính nâng đỡ và gợi mở câu hỏi nhẹ nhàng để người dùng bộc bạch."
        )

        if provider == "gemini":
            model = settings.AI_MODEL_NAME or "gemini-1.5-flash"
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
            contents = []
            if history:
                for h in history[-6:]:
                    role = "user" if h.get("sender_type") == "user" else "model"
                    contents.append({"role": role, "parts": [{"text": h.get("content", "")}]})
            contents.append({"role": "user", "parts": [{"text": message}]})

            payload = {
                "contents": contents,
                "systemInstruction": {"parts": [{"text": system_instruction}]},
                "generationConfig": {"temperature": 0.7},
            }
            with httpx.Client(timeout=20.0) as client:
                res = client.post(url, params={"key": settings.AI_API_KEY}, json=payload)
                res.raise_for_status()
                data = res.json()
                return data["candidates"][0]["content"]["parts"][0]["text"].strip()

        elif provider == "openai":
            model = settings.AI_MODEL_NAME or "gpt-4o-mini"
            url = "https://api.openai.com/v1/chat/completions"
            messages = [{"role": "system", "content": system_instruction}]
            if history:
                for h in history[-6:]:
                    role = "user" if h.get("sender_type") == "user" else "assistant"
                    messages.append({"role": role, "content": h.get("content", "")})
            messages.append({"role": "user", "content": message})

            with httpx.Client(timeout=20.0) as client:
                res = client.post(
                    url,
                    headers={"Authorization": f"Bearer {settings.AI_API_KEY}"},
                    json={"model": model, "messages": messages, "temperature": 0.7},
                )
                res.raise_for_status()
                data = res.json()
                return data["choices"][0]["message"]["content"].strip()

        return cls._generate_mock_chat_reply(message)
