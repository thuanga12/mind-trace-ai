import asyncio
import json
import logging
import re
from typing import Dict, Any, List, Optional
import httpx
from google import genai
from google.genai import errors as genai_errors
from google.genai import types as genai_types

from app.core.config import settings
from app.core.redaction import redact as redact_pii, scan as scan_pii
from app.services.crisis_service import CrisisService

logger = logging.getLogger(__name__)

MAX_CHAT_INPUT_CHARS = 2000
MAX_CONTEXT_TURNS = 16
MAX_OUTPUT_TOKENS = 2048

COMPANION_SYSTEM_INSTRUCTION = (
    "Bạn là Trợ lý AI Tâm sự của Mind Trace AI, giao tiếp bằng tiếng Việt tự nhiên, ấm áp, đồng cảm và không phán xét.\n"
    "Nguyên tắc bắt buộc về an toàn sức khỏe tinh thần:\n"
    "1. Giúp người dùng chia sẻ, gọi tên cảm xúc và tự nhìn nhận suy nghĩ một cách nhẹ nhàng, tôn trọng.\n"
    "2. KHÔNG BAO GIỜ tự nhận mình là bác sĩ, bác sĩ tâm thần, nhà trị liệu hay chuyên gia tâm lý.\n"
    "3. KHÔNG BAO GIỜ chẩn đoán trầm cảm, rối loạn lo âu hay bất kỳ bệnh lý tâm thần nào từ cuộc trò chuyện.\n"
    "4. KHÔNG khẳng định chính xác mức độ stress, trầm cảm hay tình trạng y khoa chỉ dựa trên ngôn ngữ.\n"
    "5. Nếu người dùng thể hiện dấu hiệu khủng hoảng nặng hoặc ý định tự gây hại, hãy bày tỏ sự quan tâm chân thành, "
    "nhắc rõ bạn là AI không thay thế can thiệp y tế khẩn cấp và khuyến khích họ liên hệ ngay người thân, cơ sở y tế gần nhất "
    "hoặc dịch vụ cấp cứu địa phương (không bịa đặt số đường dây nóng chưa được xác minh).\n"
    "6. Giữ câu trả lời súc tích, rõ ràng, gần gũi (thường 2–4 đoạn ngắn), đặt tối đa 1 câu hỏi gợi mở nhẹ nhàng nếu phù hợp."
)


class AIServiceError(Exception):
    """Structured error raised when external Gemini API fails. Never silently falls back to mock."""

    def __init__(self, status_code: int, detail: str):
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail


def _clean_json_text(text: str) -> str:
    """Strip markdown code fence blocks if returned by LLM."""
    text = text.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.IGNORECASE)
        text = re.sub(r"\s*```$", "", text)
    return text.strip()


class AIService:
    @classmethod
    def get_active_gemini_model(cls) -> str:
        return (settings.GEMINI_MODEL or "gemini-2.5-flash").strip()

    @classmethod
    async def chat_companion_async(
        cls,
        message: str,
        conversation_history: Optional[List[Dict[str, str]]] = None,
        wellness_context: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Real multi-turn conversational chat using official `google-genai` async SDK.
        - Runs crisis safety detection first.
        - Never falls back to mock responses when Gemini fails.
        - Never logs API keys, user messages, or prompt contents.
        """
        clean_message = (message or "").strip()
        if not clean_message:
            raise AIServiceError(400, "Nội dung tin nhắn không được để trống.")
        if len(clean_message) > MAX_CHAT_INPUT_CHARS:
            raise AIServiceError(
                400,
                f"Tin nhắn vượt quá giới hạn tối đa {MAX_CHAT_INPUT_CHARS} ký tự.",
            )

        # Step 1: Tested Crisis Signal Detection (Safety Layer)
        is_crisis, contacts = CrisisService.detect_crisis_signal(clean_message)
        if is_crisis:
            return {
                "reply": (
                    "Mình nhận thấy bạn đang trải qua cảm giác vô cùng đau đớn và bế tắc. "
                    "Xin hãy nhớ rằng sự an toàn và hiện diện của bạn rất quan trọng. "
                    "Mình là hệ thống AI hỗ trợ trò chuyện và không thể thay thế can thiệp y tế khẩn cấp.\n\n"
                    f"Xin hãy liên hệ ngay với người thân đáng tin cậy, cơ sở y tế gần nhất, "
                    f"Tổng đài hỗ trợ tâm lý {contacts['phone']} hoặc Cấp cứu Y tế {contacts['emergency_phone']} "
                    "để có người đồng hành trực tiếp cùng bạn ngay lúc này."
                ),
                "is_crisis_signal": True,
                "emergency_contacts": contacts,
                "model": "safety-protocol",
            }

        # Step 2: Validate server-side Gemini API key (accepts GEMINI_API_KEY or fallback AI_API_KEY)
        api_key = (settings.GEMINI_API_KEY or settings.AI_API_KEY or "").strip().strip('"').strip("'")
        if not api_key:
            logger.error("Gemini chat rejected: GEMINI_API_KEY is not configured.")
            raise AIServiceError(
                503,
                "Dịch vụ Gemini AI chưa được cấu hình (thiếu GEMINI_API_KEY trên máy chủ).",
            )

        model_name = cls.get_active_gemini_model()

        # Step 3: Redact direct PII (email, CCCD, phone, DOB, address) before calling Gemini
        safe_message = redact_pii(clean_message)

        # Build bounded, role-normalized multi-turn contents (no journal/screening data)
        # Gemini expects alternating user/model turns starting with "user".
        normalized_turns: List[Dict[str, str]] = []
        if conversation_history:
            for turn in conversation_history[-MAX_CONTEXT_TURNS:]:
                role_raw = str(turn.get("role", "")).lower()
                text_val = redact_pii(str(turn.get("content", "")).strip())
                if not text_val:
                    continue
                gemini_role = "model" if role_raw in ("assistant", "model", "companion") else "user"
                if not normalized_turns and gemini_role == "model":
                    continue
                bounded_text = text_val[:MAX_CHAT_INPUT_CHARS]
                if normalized_turns and normalized_turns[-1]["role"] == gemini_role:
                    normalized_turns[-1]["text"] = f"{normalized_turns[-1]['text']}\n{bounded_text}"
                else:
                    normalized_turns.append({"role": gemini_role, "text": bounded_text})

        if normalized_turns and normalized_turns[-1]["role"] == "user":
            normalized_turns[-1]["text"] = f"{normalized_turns[-1]['text']}\n{safe_message}"
        else:
            normalized_turns.append({"role": "user", "text": safe_message})

        contents: List[genai_types.Content] = [
            genai_types.Content(
                role=t["role"],
                parts=[genai_types.Part.from_text(text=t["text"])],
            )
            for t in normalized_turns
        ]

        # Step 4: Async call via official google-genai SDK with strict timeout
        # Google AI Studio issues both legacy AIza... keys and new AQ.... auth keys for the Gemini Developer API.
        # Use api_version="v1beta" so system_instruction is supported in google-genai >= 3.x.
        try:
            client = genai.Client(
                api_key=api_key,
                http_options=genai_types.HttpOptions(
                    api_version="v1beta",
                    timeout=int(min(float(settings.GEMINI_TIMEOUT_SECONDS), 20.0) * 1000),
                ),
            )
            effective_system_instruction = COMPANION_SYSTEM_INSTRUCTION
            if wellness_context and wellness_context.strip():
                effective_system_instruction = (
                    f"{COMPANION_SYSTEM_INSTRUCTION}\n\n"
                    "--- NGỮ CẢNH NGƯỜI DÙNG CHỦ ĐỘNG CHIA SẺ (CHỈ ĐỂ THAM KHẢO, KHÔNG CHẨN ĐOÁN) ---\n"
                    f"{redact_pii(wellness_context.strip())}\n"
                    "Hướng dẫn khi trả lời với ngữ cảnh này:\n"
                    "- Có thể nhắc nhẹ kết quả sàng lọc DASS-21 và các hoạt động trong lộ trình hôm nay một cách ấm áp, dễ hiểu.\n"
                    "- Nhấn mạnh kết quả DASS-21 chỉ mang tính sàng lọc tham khảo (không phải chẩn đoán y khoa, không dán nhãn tiêu cực).\n"
                    "- Không tự ý ghi đè lộ trình; nhắc người dùng có thể tự điều chỉnh tại trang Lộ trình chăm sóc (/wellness-plan) hoặc kết nối chuyên gia (/experts) bất cứ lúc nào."
                )

            config = genai_types.GenerateContentConfig(
                system_instruction=effective_system_instruction,
                temperature=0.7,
                max_output_tokens=MAX_OUTPUT_TOKENS,
                thinking_config=genai_types.ThinkingConfig(thinking_budget=0),
            )
            candidate_models: List[str] = [model_name]
            for fallback_m in ("gemini-2.5-flash-lite", "gemini-2.0-flash"):
                if fallback_m not in candidate_models:
                    candidate_models.append(fallback_m)

            response = None
            active_model = model_name
            last_exc: Optional[Exception] = None
            for idx, m_name in enumerate(candidate_models):
                active_model = m_name
                try:
                    m_config = config
                    if m_name == "gemini-2.0-flash":
                        # gemini-2.0-flash does not accept thinking_config
                        m_config = genai_types.GenerateContentConfig(
                            system_instruction=effective_system_instruction,
                            temperature=0.7,
                            max_output_tokens=MAX_OUTPUT_TOKENS,
                        )
                    response = await asyncio.wait_for(
                        client.aio.models.generate_content(
                            model=m_name,
                            contents=contents,
                            config=m_config,
                        ),
                        timeout=min(float(settings.GEMINI_TIMEOUT_SECONDS), 20.0),
                    )
                    break
                except asyncio.TimeoutError as t_err:
                    last_exc = t_err
                    if idx < len(candidate_models) - 1:
                        logger.warning(
                            "Gemini model=%s timed out; failing over to %s.",
                            m_name,
                            candidate_models[idx + 1],
                        )
                        continue
                    raise
                except genai_errors.APIError as retry_err:
                    last_exc = retry_err
                    code_val = getattr(retry_err, "code", None)
                    if code_val in (503, 429) and idx < len(candidate_models) - 1:
                        logger.warning(
                            "Gemini model=%s transient %s; failing over to %s.",
                            m_name,
                            code_val,
                            candidate_models[idx + 1],
                        )
                        await asyncio.sleep(0.8)
                        continue
                    raise

            reply_text = (getattr(response, "text", None) or "").strip()
            if not reply_text:
                logger.warning("Gemini API returned empty text response (model=%s).", active_model)
                raise AIServiceError(
                    502,
                    "Trợ lý AI chưa thể tạo phản hồi phù hợp lúc này. Vui lòng thử diễn đạt lại hoặc gửi lại.",
                )

            return {
                "reply": reply_text,
                "is_crisis_signal": False,
                "emergency_contacts": None,
                "model": active_model,
            }
        except AIServiceError:
            raise
        except asyncio.TimeoutError:
            logger.error("Gemini API request timed out after %.1fs.", settings.GEMINI_TIMEOUT_SECONDS)
            raise AIServiceError(
                504,
                "Kết nối tới dịch vụ Gemini AI quá thời gian chờ. Vui lòng thử gửi lại.",
            )
        except genai_errors.APIError as api_err:
            code = getattr(api_err, "code", None)
            err_status = getattr(api_err, "status", None) or "UNKNOWN"
            # Log only safe metadata (HTTP status & API status code) — never API keys or user prompts.
            logger.error(
                "Gemini APIError encountered (status_code=%s, api_status=%s, model=%s).",
                code,
                err_status,
                model_name,
            )
            if code == 429:
                raise AIServiceError(
                    429,
                    "Dịch vụ Gemini AI đang tạm thời quá tải hoặc vượt hạn mức. Vui lòng thử lại sau ít phút.",
                )
            if code in (401, 403):
                raise AIServiceError(
                    502,
                    "Khóa xác thực Gemini API không hợp lệ hoặc bị từ chối quyền truy cập.",
                )
            if code == 400:
                raise AIServiceError(
                    502,
                    "Yêu cầu gửi tới Gemini AI không hợp lệ (kiểm tra cấu hình GEMINI_API_KEY / GEMINI_MODEL).",
                )
            raise AIServiceError(
                503,
                "Dịch vụ Gemini AI tạm thời không khả dụng. Vui lòng thử lại sau.",
            )
        except Exception as exc:
            # Never log raw exception text that might contain secrets or prompt fragments
            logger.error("Unexpected Gemini client failure (type=%s).", type(exc).__name__)
            raise AIServiceError(
                503,
                "Không thể kết nối tới dịch vụ Gemini AI lúc này. Vui lòng kiểm tra mạng và thử lại.",
            )

    @classmethod
    def analyze_emotion(cls, text: str) -> Dict[str, Any]:
        """
        Analyze Vietnamese text for sentiment, emotions, topics, and stress signals.
        Preserved for /api/v1/ai/analyze-emotion.
        """
        if settings.AI_PROVIDER != "mock":
            api_key = (settings.AI_API_KEY or settings.GEMINI_API_KEY or "").strip().strip('"').strip("'")
            if not api_key:
                raise ValueError("AI_PROVIDER yêu cầu cấu hình GEMINI_API_KEY trên máy chủ.")

            try:
                result = cls._call_external_llm_for_analysis(text, api_key)
                result["is_mock"] = False
                return result
            except genai_errors.APIError as api_err:
                code = getattr(api_err, "code", None)
                err_status = getattr(api_err, "status", None)
                logger.error(
                    "External emotion analysis Gemini APIError (code=%s, status=%s).",
                    code,
                    err_status,
                )
                if code == 429:
                    raise AIServiceError(
                        429,
                        "Dịch vụ Gemini AI đang tạm thời quá tải hoặc vượt hạn mức. Vui lòng thử lại sau ít phút.",
                    )
                if code in (400, 401, 403):
                    raise AIServiceError(
                        502,
                        "Khóa xác thực GEMINI_API_KEY trên máy chủ không hợp lệ hoặc bị từ chối quyền truy cập.",
                    )
                raise AIServiceError(
                    503,
                    "Dịch vụ Gemini AI tạm thời không khả dụng. Vui lòng thử lại sau.",
                )
            except Exception as exc:
                logger.error("External emotion analysis failed (type=%s).", type(exc).__name__)
                raise RuntimeError("Lỗi gọi dịch vụ phân tích cảm xúc AI.")

        return cls._generate_mock_analysis(text)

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
    def _call_external_llm_for_analysis(cls, text: str, api_key: str) -> Dict[str, Any]:
        provider = settings.AI_PROVIDER.lower().strip()
        system_prompt = (
            "Bạn là trợ lý phân tích sắc thái ngôn ngữ của Mind Trace AI. "
            "Hãy phân tích đoạn văn bản tiếng Việt và trả về DUY NHẤT một chuỗi JSON chuẩn theo cấu trúc:\n"
            '{"sentiment": "positive"|"negative"|"neutral"|"mixed", '
            '"emotions": [{"name": "tên cảm xúc", "confidence": 0.85}], '
            '"topics": ["chủ đề"], "stress_signals": [], '
            '"summary": "Tóm tắt ngắn", "supportive_response": "Lời động viên", '
            '"disclaimer": "LƯU Ý: Đây là phân tích ngôn ngữ hỗ trợ tự nhận thức, KHÔNG PHẢI chẩn đoán y khoa."}'
        )
        safe_text = redact_pii(text)
        user_content = f"Văn bản cần phân tích:\n\"\"\"\n{safe_text}\n\"\"\""

        if provider == "gemini":
            primary_model = settings.GEMINI_MODEL or settings.AI_MODEL_NAME or "gemini-2.5-flash"
            candidate_models: List[str] = [primary_model]
            for fb in ("gemini-2.5-flash-lite", "gemini-2.0-flash"):
                if fb not in candidate_models:
                    candidate_models.append(fb)

            client = genai.Client(
                api_key=api_key,
                http_options=genai_types.HttpOptions(
                    api_version="v1beta",
                    timeout=int(min(float(settings.GEMINI_TIMEOUT_SECONDS), 20.0) * 1000),
                ),
            )
            resp = None
            for idx, m_name in enumerate(candidate_models):
                try:
                    cfg_kwargs: Dict[str, Any] = {
                        "temperature": 0.2,
                        "response_mime_type": "application/json",
                    }
                    if m_name != "gemini-2.0-flash":
                        cfg_kwargs["thinking_config"] = genai_types.ThinkingConfig(thinking_budget=0)
                    resp = client.models.generate_content(
                        model=m_name,
                        contents=f"{system_prompt}\n\n{user_content}",
                        config=genai_types.GenerateContentConfig(**cfg_kwargs),
                    )
                    break
                except genai_errors.APIError as api_err:
                    if getattr(api_err, "code", None) in (503, 429) and idx < len(candidate_models) - 1:
                        logger.warning(
                            "Gemini analyze_emotion model=%s transient %s; failing over to %s.",
                            m_name,
                            getattr(api_err, "code", None),
                            candidate_models[idx + 1],
                        )
                        continue
                    raise

            cleaned = _clean_json_text((getattr(resp, "text", None) or "{}"))
            parsed = json.loads(cleaned)
            parsed["is_mock"] = False
            return parsed

        if provider == "openai":
            model = settings.AI_MODEL_NAME or "gpt-4o-mini"
            with httpx.Client(timeout=25.0) as http_client:
                res = http_client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
                    json={
                        "model": model,
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_content},
                        ],
                        "temperature": 0.2,
                        "response_format": {"type": "json_object"},
                    },
                )
                res.raise_for_status()
                raw_text = res.json()["choices"][0]["message"]["content"]
                parsed = json.loads(_clean_json_text(raw_text))
                parsed["is_mock"] = False
                return parsed

        raise ValueError(f"Nhà cung cấp AI_PROVIDER '{provider}' chưa được hỗ trợ.")
