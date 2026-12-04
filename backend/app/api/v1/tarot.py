import hashlib
import hmac
import random
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from zoneinfo import ZoneInfo
from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from jose import jwt
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from app.core.config import settings
from app.core.deps import get_current_user, require_vip, is_user_vip_active, MongoUser
from app.core.mongodb import MongoDBManager
from app.schemas.schemas import TarotReadingRequest, TarotReadingResponse, TarotSaveRequest

router = APIRouter(prefix="/tarot", tags=["Tarot Self-Reflection"])

DAILY_GUEST_LIMIT = 3
GUEST_COOKIE_NAME = "mt_guest_session"

try:
    VN_TZ = ZoneInfo("Asia/Ho_Chi_Minh")
except Exception:
    VN_TZ = timezone(timedelta(hours=7))


def get_vn_now(now_utc: Optional[datetime] = None) -> datetime:
    """Return current server time in Asia/Ho_Chi_Minh timezone."""
    if now_utc is None:
        return datetime.now(VN_TZ)
    if now_utc.tzinfo is None:
        now_utc = now_utc.replace(tzinfo=timezone.utc)
    return now_utc.astimezone(VN_TZ)


def get_vn_date_str(now_utc: Optional[datetime] = None) -> str:
    """Return YYYY-MM-DD in Asia/Ho_Chi_Minh timezone."""
    return get_vn_now(now_utc).strftime("%Y-%m-%d")


def get_vn_next_reset_iso(now_utc: Optional[datetime] = None) -> str:
    """Return ISO timestamp of next midnight in Asia/Ho_Chi_Minh."""
    vn_now = get_vn_now(now_utc)
    next_midnight = (vn_now + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
    return next_midnight.isoformat()


def _sign_guest_session_id(raw_id: str) -> str:
    sig = hmac.new(
        settings.SECRET_KEY.encode("utf-8"),
        raw_id.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()[:24]
    return f"{raw_id}.{sig}"


def _verify_guest_cookie(cookie_value: Optional[str]) -> Optional[str]:
    if not cookie_value or "." not in cookie_value:
        return None
    parts = cookie_value.rsplit(".", 1)
    if len(parts) != 2:
        return None
    raw_id, sig = parts
    if not raw_id or len(raw_id) < 12 or len(raw_id) > 80:
        return None
    expected = _sign_guest_session_id(raw_id).rsplit(".", 1)[1]
    if hmac.compare_digest(sig, expected):
        return raw_id
    return None


def _get_or_issue_guest_session(request: Request, response: Response) -> str:
    """Read signed HttpOnly guest session cookie or issue a new one."""
    existing = _verify_guest_cookie(request.cookies.get(GUEST_COOKIE_NAME))
    if existing:
        return existing
    new_raw = secrets.token_urlsafe(24)
    signed = _sign_guest_session_id(new_raw)
    response.set_cookie(
        key=GUEST_COOKIE_NAME,
        value=signed,
        httponly=True,
        samesite="lax",
        max_age=60 * 60 * 24 * 365,
        path="/",
    )
    return new_raw


async def _get_optional_authenticated_user(request: Request) -> Optional[Dict[str, Any]]:
    """Non-failing auth check to see if caller is already logged in."""
    token: Optional[str] = None
    auth_header = request.headers.get("Authorization")
    if auth_header and auth_header.startswith("Bearer "):
        token = auth_header[7:].strip()
    elif request.cookies.get("access_token"):
        cookie_tok = request.cookies.get("access_token", "")
        token = cookie_tok[7:].strip() if cookie_tok.startswith("Bearer ") else cookie_tok.strip()

    if not token:
        return None
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        user_id = payload.get("sub")
        if not user_id:
            return None
        db = MongoDBManager.get_db()
        conds: List[Dict[str, Any]] = [{"_id": user_id}]
        try:
            conds.append({"_id": ObjectId(user_id)})
        except Exception:
            pass
        user_doc = await db.users.find_one({"$or": conds})
        if user_doc and user_doc.get("is_active", True):
            return {
                "id": str(user_doc["_id"]),
                "is_vip": is_user_vip_active(
                    bool(user_doc.get("is_vip", False)),
                    user_doc.get("vip_expires_at"),
                ),
            }
    except Exception:
        return None
    return None

TAROT_DECK = [
    {
        "id": 0,
        "name_en": "The Fool",
        "name_vi": "Kẻ Khờ Khạo (The Fool)",
        "element": "Không khí",
        "keywords": ["Khởi đầu mới", "Tự do", "Sự ngây thơ", "Tiềm năng vô hạn"],
        "meaning_upright": "The Fool đại diện cho bước nhảy niềm tin vào một chương mới của cuộc đời. Bạn được khuyến khích buông bỏ nỗi sợ hãi về những điều chưa biết và tin tưởng vào hành trình phía trước.",
        "reflection_prompt": "Nếu không bị nỗi sợ thất bại cản bước, quyết định can đảm nhất mà bạn muốn thực hiện ngay lúc này là gì?",
        "image_url": "https://images.unsplash.com/photo-1633511090164-b43840ea1607?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 1,
        "name_en": "The Magician",
        "name_vi": "Nhà Ảo Thuật (The Magician)",
        "element": "Không khí",
        "keywords": ["Ý chí", "Năng lực biểu hiện", "Sự tháo vát", "Hành động"],
        "meaning_upright": "Bạn đang sở hữu đầy đủ mọi công cụ và nguồn lực cần thiết để biến suy nghĩ thành hiện thực. Đây là thời điểm tập trung ý chí và hành động có chủ đích.",
        "reflection_prompt": "Điểm mạnh hoặc kỹ năng đặc biệt nào của bạn đang chưa được khai thác trọn vẹn?",
        "image_url": "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 2,
        "name_en": "The High Priestess",
        "name_vi": "Nữ Đại Tư Tế (The High Priestess)",
        "element": "Nước",
        "keywords": ["Trực giác", "Trí tuệ tiềm thức", "Bí ẩn", "Khoảng lặng"],
        "meaning_upright": "Lời nhắc nhở hãy lắng nghe tiếng nói nhỏ nhẹ bên trong bạn. Câu trả lời không nằm ở sự hối hả bên ngoài mà ở sự tĩnh lặng của tâm hồn.",
        "reflection_prompt": "Trực giác mách bảo bạn điều gì về tình huống hiện tại mà lý trí của bạn đang cố gắng phớt lờ?",
        "image_url": "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 3,
        "name_en": "The Empress",
        "name_vi": "Hoàng Hậu (The Empress)",
        "element": "Đất",
        "keywords": ["Nuôi dưỡng", "Sự dồi dào", "Sáng tạo", "Lòng trắc ẩn"],
        "meaning_upright": "Thời điểm để dịu dàng và nuôi dưỡng bản thân như một người mẹ yêu thương con cái. Hãy quan tâm đến các nhu cầu thể chất, cảm xúc và để sự sáng tạo tự do nở hoa.",
        "reflection_prompt": "Bạn có thể đối xử bao dung và dịu dàng hơn với chính mình hôm nay bằng hành động cụ thể nào?",
        "image_url": "https://images.unsplash.com/photo-1534447677768-be436bb09401?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 4,
        "name_en": "The Emperor",
        "name_vi": "Hoàng Đế (The Emperor)",
        "element": "Lửa",
        "keywords": ["Cấu trúc", "Kỷ luật", "Vững chãi", "Tự chủ"],
        "meaning_upright": "Hoàng Đế mang năng lượng của trật tự, ranh giới lành mạnh và sự kiên định. Khi thiết lập được nhịp sống rõ ràng, bạn sẽ cảm thấy an toàn và chủ động hơn trước biến động.",
        "reflection_prompt": "Ranh giới hoặc thói quen kỷ luật nào đang cần được thiết lập để bảo vệ sự bình yên của bạn?",
        "image_url": "https://images.unsplash.com/photo-1519681393784-d120267933ba?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 6,
        "name_en": "The Lovers",
        "name_vi": "Đôi Tình Nhân (The Lovers)",
        "element": "Không khí",
        "keywords": ["Sự hài hòa", "Lựa chọn từ trái tim", "Kết nối chân thành", "Giá trị cốt lõi"],
        "meaning_upright": "Lá bài không chỉ nói về tình yêu đôi lứa mà còn là sự đồng điệu giữa lời nói, hành động và giá trị sâu thẳm bên trong bạn khi đứng trước một lựa chọn quan trọng.",
        "reflection_prompt": "Lựa chọn hiện tại của bạn đang xuất phát từ giá trị thật của chính mình hay từ kỳ vọng của người khác?",
        "image_url": "https://images.unsplash.com/photo-1518837695005-2083093ee35b?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 7,
        "name_en": "The Chariot",
        "name_vi": "Cỗ Xe Chiến Thắng (The Chariot)",
        "element": "Nước",
        "keywords": ["Tiến về phía trước", "Quyết tâm", "Điều hướng cảm xúc", "Vượt chướng ngại"],
        "meaning_upright": "Bạn có khả năng dung hòa những luồng cảm xúc trái ngược để tiếp tục tiến bước. Sự tập trung và kiên trì sẽ giúp bạn làm chủ hướng đi của mình.",
        "reflection_prompt": "Mục tiêu nào xứng đáng để bạn dồn toàn tâm lực trong giai đoạn sắp tới?",
        "image_url": "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 8,
        "name_en": "Strength",
        "name_vi": "Sức Mạnh Nội Tâm (Strength)",
        "element": "Lửa",
        "keywords": ["Lòng can đảm dịu dàng", "Kiên nhẫn", "Tự trắc ẩn", "Bản lĩnh"],
        "meaning_upright": "Sức mạnh thực sự không đến từ sự cứng nhắc hay áp đặt, mà từ khả năng ôm ấp những phần dễ tổn thương của bản thân với lòng kiên nhẫn và sự điềm tĩnh.",
        "reflection_prompt": "Trong thử thách gần đây, sự kiên nhẫn và dịu dàng đã giúp bạn vượt qua như thế nào?",
        "image_url": "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 9,
        "name_en": "The Hermit",
        "name_vi": "Ẩn Sĩ (The Hermit)",
        "element": "Đất",
        "keywords": ["Tự chiêm nghiệm", "Tìm kiếm chân lý", "Khoảng lặng cô đơn", "Ánh sáng nội tâm"],
        "meaning_upright": "Một giai đoạn rút lui có ý thức khỏi những ồn ào thế sự để nhìn sâu vào tâm thức của chính mình. Ngọn đèn của ẩn sĩ chiếu sáng từng bước chân trong sự thật.",
        "reflection_prompt": "Khi ở một mình trong không gian yên tĩnh, điều gì thực sự làm trái tim bạn thổn thức?",
        "image_url": "https://images.unsplash.com/photo-1509198397868-475647b2a1e5?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 10,
        "name_en": "Wheel of Fortune",
        "name_vi": "Bánh Xe Vận Mệnh (Wheel of Fortune)",
        "element": "Lửa",
        "keywords": ["Chu kỳ đổi thay", "Bước ngoặt", "Linh hoạt", "Cơ hội mới"],
        "meaning_upright": "Mọi giai đoạn đều vận động theo chu kỳ. Khi biết chấp nhận sự thay đổi với tâm thế cởi mở, bạn sẽ nhận ra những cơ hội mới đang mở ra từ chính chuyển động đó.",
        "reflection_prompt": "Sự thay đổi nào trong cuộc sống hiện tại đang mời gọi bạn thích nghi theo một cách nhẹ nhàng hơn?",
        "image_url": "https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 11,
        "name_en": "Justice",
        "name_vi": "Công Lý & Cân Bằng (Justice)",
        "element": "Không khí",
        "keywords": ["Sự trung thực", "Cân bằng", "Nhân quả", "Sáng suốt"],
        "meaning_upright": "Lá bài khuyến khích cái nhìn khách quan, công bằng với cả bản thân và người khác. Sự rõ ràng đến từ việc dám nhìn thẳng vào sự thật và chịu trách nhiệm cho lựa chọn của mình.",
        "reflection_prompt": "Có điều gì trong cuộc sống hiện tại đang bị mất cân bằng và cần bạn điều chỉnh lại không?",
        "image_url": "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 14,
        "name_en": "Temperance",
        "name_vi": "Điều Hòa & Cân Bằng (Temperance)",
        "element": "Lửa",
        "keywords": ["Hài hòa", "Kiên nhẫn", "Chữa lành dịu nhẹ", "Điều độ"],
        "meaning_upright": "Lá bài nhắc nhở rằng sự bình an đến từ nhịp độ vừa phải, không vội vã cũng không ép mình quá sức. Khi bạn kết hợp lý trí và cảm xúc một cách dịu dàng, mọi việc sẽ dần vào guồng.",
        "reflection_prompt": "Hôm nay bạn có thể làm chậm lại ở một điểm nhỏ nào để cơ thể và tâm trí được thở đều hơn?",
        "image_url": "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 17,
        "name_en": "The Star",
        "name_vi": "Ngôi Sao (The Star)",
        "element": "Không khí",
        "keywords": ["Hy vọng", "Chữa lành", "Niềm tin", "Sự soi sáng"],
        "meaning_upright": "Sau cơn bão táp là ánh sáng êm dịu của Ngôi Sao. Lá bài mang thông điệp chữa lành sâu sắc, khôi phục niềm tin vào cuộc sống và tương lai tươi sáng phía trước.",
        "reflection_prompt": "Điều gì đang đem lại cho bạn nguồn cảm hứng và hy vọng trong giai đoạn này?",
        "image_url": "https://images.unsplash.com/photo-1506703719100-a0f3a48c0f86?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 19,
        "name_en": "The Sun",
        "name_vi": "Mặt Trời (The Sun)",
        "element": "Lửa",
        "keywords": ["Niềm vui", "Sự rõ ràng", "Năng lượng tích cực", "Ấm áp"],
        "meaning_upright": "Sự ấm áp, tràn đầy năng lượng và thành công rực rỡ. Mọi bóng tối mập mờ tan biến dưới ánh sáng chan hòa của Mặt Trời.",
        "reflection_prompt": "Khoảnh khắc nào trong ngày hôm nay đã khiến bạn cảm thấy ấm áp và biết ơn nhất?",
        "image_url": "https://images.unsplash.com/photo-1502082553048-f009c37129b9?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 21,
        "name_en": "The World",
        "name_vi": "Thế Giới Trọn Vẹn (The World)",
        "element": "Đất",
        "keywords": ["Trọn vẹn", "Ghi nhận hành trình", "Khép lại êm đẹp", "Mở chương mới"],
        "meaning_upright": "Bạn đã đi qua một chặng đường đáng trân trọng và tích lũy được nhiều bài học quý giá. Đây là lúc ghi nhận nỗ lực của chính mình và nhẹ nhàng bước sang một chương mới.",
        "reflection_prompt": "Điều gì bạn đã kiên trì vượt qua trong thời gian gần đây xứng đáng được bạn tự vỗ về và ghi nhận?",
        "image_url": "https://images.unsplash.com/photo-1469474968028-56623f02e42e?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 22,
        "name_en": "Ace of Cups",
        "name_vi": "Khởi Nguồn Cảm Xúc (Ace of Cups)",
        "element": "Nước",
        "keywords": ["Lòng tự trắc ẩn", "Sự dịu dàng", "Mở lòng", "Nguồn cảm hứng"],
        "meaning_upright": "Một dòng chảy cảm xúc trong lành và bao dung đang mời gọi bạn đối xử thật tử tế với trái tim mình. Hãy cho phép mình đón nhận những điều ấm áp nhỏ bé quanh bạn.",
        "reflection_prompt": "Nếu một người bạn thân đang ở hoàn cảnh giống bạn hôm nay, bạn sẽ nói lời dịu dàng nào với họ?",
        "image_url": "https://images.unsplash.com/photo-1505118380757-91f5f5632de0?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 23,
        "name_en": "Six of Wands",
        "name_vi": "Ghi Nhận Nỗ Lực (Six of Wands)",
        "element": "Lửa",
        "keywords": ["Tự tin", "Bước tiến nhỏ", "Vững vàng", "Khích lệ"],
        "meaning_upright": "Mỗi nỗ lực bền bỉ của bạn đều có giá trị, kể cả những bước tiến rất nhỏ mà người khác chưa kịp thấy. Hãy tin vào khả năng tự điều hướng của mình trong chặng đường phía trước.",
        "reflection_prompt": "Một chiến thắng nhỏ trong tuần này khiến bạn cảm thấy tự hào về sự cố gắng của mình là gì?",
        "image_url": "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 24,
        "name_en": "Three of Pentacles",
        "name_vi": "Đồng Hành & Xây Dựng (Three of Pentacles)",
        "element": "Đất",
        "keywords": ["Học hỏi", "Hợp tác", "Xây dựng từng bước", "Hỗ trợ"],
        "meaning_upright": "Bạn không cần phải gánh vác mọi thứ một mình. Việc chia nhỏ mục tiêu, học hỏi từ trải nghiệm và đón nhận sự đồng hành từ người đáng tin cậy sẽ giúp hành trình nhẹ nhàng hơn nhiều.",
        "reflection_prompt": "Ai là người bạn có thể chia sẻ hoặc nhờ một góc nhìn khách quan cho việc bạn đang băn khoăn?",
        "image_url": "https://images.unsplash.com/photo-1441974231531-c6227db76b6e?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 5,
        "name_en": "The Hierophant",
        "name_vi": "Người Dẫn Đường (The Hierophant)",
        "element": "Đất",
        "keywords": ["Tri thức", "Giá trị bền vững", "Học hỏi", "Định hướng"],
        "meaning_upright": "Những nguyên tắc sống lành mạnh và sự học hỏi từ người đi trước có thể trở thành điểm tựa vững vàng giúp bạn đi qua giai đoạn nhiều lựa chọn.",
        "reflection_prompt": "Một bài học hoặc lời khuyên ý nghĩa nào đã từng giúp bạn giữ vững bình tâm?",
        "image_url": "https://images.unsplash.com/photo-1507842217343-583bb7270b66?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 20,
        "name_en": "Judgement",
        "name_vi": "Thức Tỉnh & Đổi Mới (Judgement)",
        "element": "Lửa",
        "keywords": ["Nhìn lại bao dung", "Tha thứ cho bản thân", "Bước sang trang mới", "Rõ ràng"],
        "meaning_upright": "Lá bài mời bạn nhìn lại chặng đường cũ với sự bao dung, buông bỏ những tự trách không cần thiết và đón nhận một phiên bản trưởng thành hơn của chính mình.",
        "reflection_prompt": "Điều gì ở quá khứ mà bạn đã sẵn sàng tha thứ cho bản thân để bước tiếp nhẹ nhàng hơn?",
        "image_url": "https://images.unsplash.com/photo-1470252649378-9c29740c9fa8?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 25,
        "name_en": "Ace of Wands",
        "name_vi": "Tia Sáng Cảm Hứng (Ace of Wands)",
        "element": "Lửa",
        "keywords": ["Cảm hứng mới", "Nhiệt huyết", "Khởi xướng", "Sáng tạo"],
        "meaning_upright": "Một ý tưởng hoặc nguồn cảm hứng mới đang nhen nhóm. Bạn không cần kế hoạch hoàn hảo ngay lập tức — chỉ cần thử một bước nhỏ đầu tiên để nuôi dưỡng tia sáng này.",
        "reflection_prompt": "Điều gì gần đây khiến bạn tò mò hoặc muốn thử nghiệm dù chỉ trong 10 phút mỗi ngày?",
        "image_url": "https://images.unsplash.com/photo-1495616811223-4d98c6e9c869?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 26,
        "name_en": "Two of Wands",
        "name_vi": "Tầm Nhìn & Lập Kế Hoạch (Two of Wands)",
        "element": "Lửa",
        "keywords": ["Định hướng", "Mở rộng góc nhìn", "Chủ động", "Khám phá"],
        "meaning_upright": "Bạn đang đứng ở vị trí có thể quan sát bức tranh rộng hơn và chủ động chọn hướng đi phù hợp với nhịp độ của mình thay vì bị cuốn theo sự vội vã.",
        "reflection_prompt": "Nếu nhìn xa hơn 3 tháng tới, điều gì thực sự quan trọng nhất với sự bình yên của bạn?",
        "image_url": "https://images.unsplash.com/photo-1454496522488-7a8e488e8606?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 27,
        "name_en": "Four of Wands",
        "name_vi": "Khoảnh Khắc An Yên (Four of Wands)",
        "element": "Lửa",
        "keywords": ["Ổn định", "Ăn mừng điều nhỏ bé", "Ấm cúng", "Điểm tựa"],
        "meaning_upright": "Hãy dành một chút thời gian tận hưởng sự bình yên hiện có và ghi nhận những cột mốc nhỏ bạn đã tạo nên. Sự nghỉ ngơi cũng là một phần quan trọng của tiến bộ.",
        "reflection_prompt": "Không gian hoặc hoạt động nào giúp bạn cảm thấy an toàn và được sạc lại năng lượng nhất?",
        "image_url": "https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 28,
        "name_en": "Page of Wands",
        "name_vi": "Tinh Thần Khám Phá (Page of Wands)",
        "element": "Lửa",
        "keywords": ["Tò mò tích cực", "Học điều mới", "Linh hoạt", "Nhẹ nhàng"],
        "meaning_upright": "Giữ tâm thế của người học hỏi sẽ giúp bạn giảm bớt áp lực phải hoàn hảo. Mỗi trải nghiệm mới đều mang theo một góc nhìn thú vị để bạn hiểu mình hơn.",
        "reflection_prompt": "Bạn có thể tiếp cận thử thách hiện tại với sự tò mò thay vì lo lắng bằng cách nào?",
        "image_url": "https://images.unsplash.com/photo-1465146344425-f00d5f5c8f07?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 29,
        "name_en": "Queen of Wands",
        "name_vi": "Tự Tin Ấm Áp (Queen of Wands)",
        "element": "Lửa",
        "keywords": ["Tự tin", "Chân thành", "Năng lượng ấm", "Độc lập"],
        "meaning_upright": "Bạn có sẵn sự ấm áp và bản lĩnh để tỏa sáng theo cách rất riêng của mình. Hãy tin vào giá trị bản thân ngay cả khi bạn đang cần đi chậm lại.",
        "reflection_prompt": "Phẩm chất tốt đẹp nào của bản thân mà bạn muốn tin tưởng nhiều hơn trong tuần này?",
        "image_url": "https://images.unsplash.com/photo-1500534314209-a25ddb2bd429?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 30,
        "name_en": "Two of Cups",
        "name_vi": "Kết Nối Đồng Điệu (Two of Cups)",
        "element": "Nước",
        "keywords": ["Thấu hiểu", "Tôn trọng lẫn nhau", "Gắn kết", "Chân thành"],
        "meaning_upright": "Sự lắng nghe chân thành tạo nên cầu nối ấm áp giữa người với người — và trước hết là sự hòa thuận giữa bạn với chính cảm xúc bên trong mình.",
        "reflection_prompt": "Một cuộc trò chuyện chân thành nào có thể giúp bạn cảm thấy được thấu hiểu hơn lúc này?",
        "image_url": "https://images.unsplash.com/photo-1518173946687-a4c8892bbd9f?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 31,
        "name_en": "Three of Cups",
        "name_vi": "Sẻ Chia & Nâng Đỡ (Three of Cups)",
        "element": "Nước",
        "keywords": ["Tình bạn", "Cộng đồng lành mạnh", "Niềm vui giản dị", "Kết nối"],
        "meaning_upright": "Ở cạnh những người khiến bạn thấy thoải mái là liều thuốc tinh thần dịu nhẹ. Đừng ngại chia sẻ niềm vui nhỏ hay một lời hỏi thăm ấm áp hôm nay.",
        "reflection_prompt": "Ai là người khiến bạn cảm thấy nhẹ lòng mỗi khi trò chuyện cùng?",
        "image_url": "https://images.unsplash.com/photo-1501854140801-50d01698950b?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 32,
        "name_en": "Six of Cups",
        "name_vi": "Ký Ức Dịu Êm (Six of Cups)",
        "element": "Nước",
        "keywords": ["Sự hồn nhiên", "Ấm áp", "Chăm sóc đứa trẻ bên trong", "Bình dị"],
        "meaning_upright": "Quay về với những niềm vui giản dị — một bản nhạc quen, một ly trà ấm hay một sở thích từng yêu — có thể giúp tâm trí bạn dịu lại rất nhanh.",
        "reflection_prompt": "Một sở thích giản dị ngày nhỏ nào từng mang lại cho bạn cảm giác vui vẻ nhẹ nhàng?",
        "image_url": "https://images.unsplash.com/photo-1472214103451-9374bd1c798e?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 33,
        "name_en": "Nine of Cups",
        "name_vi": "Hài Lòng & Biết Ơn (Nine of Cups)",
        "element": "Nước",
        "keywords": ["Biết ơn", "Đủ đầy nội tâm", "Thư thái", "Trân trọng hiện tại"],
        "meaning_upright": "Sự bình an đôi khi bắt đầu từ việc nhận ra những điều nhỏ bé đang vận hành tốt đẹp quanh mình hôm nay, thay vì chỉ nhìn vào những điều còn dang dở.",
        "reflection_prompt": "Ba điều nhỏ bé hôm nay khiến bạn cảm thấy biết ơn là gì?",
        "image_url": "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 34,
        "name_en": "Ten of Cups",
        "name_vi": "Bến Đỗ Bình Yên (Ten of Cups)",
        "element": "Nước",
        "keywords": ["Hòa hợp", "Yêu thương", "Cân bằng cảm xúc", "An lành"],
        "meaning_upright": "Lá bài gửi đến lời chúc về sự hài hòa và cảm giác thuộc về. Khi bạn nuôi dưỡng lòng tử tế với bản thân, sự ấm áp ấy cũng lan tỏa ra các mối quan hệ xung quanh.",
        "reflection_prompt": "Cảm giác 'bình yên trọn vẹn' trong một ngày bình thường đối với bạn trông như thế nào?",
        "image_url": "https://images.unsplash.com/photo-1475924156734-496f6cac6ec1?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 35,
        "name_en": "Ace of Swords",
        "name_vi": "Tâm Trí Sáng Rõ (Ace of Swords)",
        "element": "Không khí",
        "keywords": ["Minh bạch", "Góc nhìn mới", "Sáng suốt", "Đơn giản hóa"],
        "meaning_upright": "Giữa nhiều suy nghĩ rối ren, một góc nhìn đơn giản và trung thực sẽ giúp bạn nhìn rõ đâu là việc thật sự cần ưu tiên lúc này.",
        "reflection_prompt": "Nếu chỉ chọn 1 điều rõ ràng nhất để tập trung hôm nay, đó sẽ là gì?",
        "image_url": "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 36,
        "name_en": "Four of Swords",
        "name_vi": "Khoảng Lặng Phục Hồi (Four of Swords)",
        "element": "Không khí",
        "keywords": ["Nghỉ ngơi chủ động", "Tái tạo năng lượng", "Tĩnh tâm", "Thư giãn"],
        "meaning_upright": "Tạm dừng lại không phải là bỏ cuộc — đó là cách thông minh để hệ thần kinh được nghỉ ngơi và hồi phục trước khi bước tiếp.",
        "reflection_prompt": "Bạn có thể dành cho mình một khoảng nghỉ không màn hình trong hôm nay vào lúc nào?",
        "image_url": "https://images.unsplash.com/photo-1502082553048-f009c37129b9?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 37,
        "name_en": "Six of Swords",
        "name_vi": "Chuyển Sang Vùng Nước Êm (Six of Swords)",
        "element": "Không khí",
        "keywords": ["Chuyển tiếp nhẹ nhàng", "Buông gánh nặng", "Hướng về phía trước", "Dịu lại"],
        "meaning_upright": "Giai đoạn căng thẳng đang dần lùi lại phía sau. Dù tiến độ chậm rãi, bạn vẫn đang di chuyển từng bước về phía vùng nước tĩnh lặng và dễ thở hơn.",
        "reflection_prompt": "Một gánh nặng tinh thần nào bạn có thể nhẹ nhàng đặt xuống hôm nay?",
        "image_url": "https://images.unsplash.com/photo-1505118380757-91f5f5632de0?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 38,
        "name_en": "Ace of Pentacles",
        "name_vi": "Hạt Mầm Vững Chãi (Ace of Pentacles)",
        "element": "Đất",
        "keywords": ["Khởi đầu thực tế", "Nền tảng tốt", "Chăm sóc cơ thể", "Cơ hội mới"],
        "meaning_upright": "Một thói quen nhỏ nhưng thiết thực — ngủ đủ hơn, ăn bữa ấm, đi bộ 10 phút — chính là hạt mầm tạo nên sự vững vàng lâu dài cho sức khỏe tinh thần.",
        "reflection_prompt": "Một thói quen chăm sóc cơ thể rất nhỏ nào bạn muốn gieo mầm từ hôm nay?",
        "image_url": "https://images.unsplash.com/photo-1441974231531-c6227db76b6e?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 39,
        "name_en": "Eight of Pentacles",
        "name_vi": "Kiên Nhẫn Từng Bước (Eight of Pentacles)",
        "element": "Đất",
        "keywords": ["Tập trung", "Tiến bộ đều đặn", "Tận tâm", "Từng bước nhỏ"],
        "meaning_upright": "Không cần nhảy vọt trong một ngày; sự kiên nhẫn làm tốt từng bước nhỏ vừa sức sẽ âm thầm đưa bạn đi rất xa.",
        "reflection_prompt": "Đâu là bước nhỏ nhất, dễ bắt đầu nhất mà bạn có thể làm trong 15 phút tới?",
        "image_url": "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=300&auto=format&fit=crop&q=80",
    },
    {
        "id": 40,
        "name_en": "Nine of Pentacles",
        "name_vi": "Tự Chủ & Thư Thái (Nine of Pentacles)",
        "element": "Đất",
        "keywords": ["Độc lập", "Tự thưởng cho mình", "Tận hưởng", "Vững vàng"],
        "meaning_upright": "Bạn xứng đáng có những khoảng thời gian riêng tư dễ chịu để tận hưởng thành quả từ sự cố gắng của chính mình.",
        "reflection_prompt": "Hôm nay bạn muốn tự thưởng cho bản thân một điều nhỏ bé nào?",
        "image_url": "https://images.unsplash.com/photo-1469474968028-56623f02e42e?w=300&auto=format&fit=crop&q=80",
    },
]

POSITION_LABELS = {
    "three": [
        "1. Nền tảng / Trạng thái đã qua",
        "2. Năng lượng & Thách thức hiện tại",
        "3. Lời gợi mở & Xu hướng phát triển",
    ],
    "daily": ["Lá bài ngày hôm nay"],
    "single": ["Góc nhìn phản chiếu"],
    "five": [
        "1. Tình huống & Năng lượng hiện tại",
        "2. Thách thức hoặc rào cản ẩn",
        "3. Nền tảng & Nguồn lực bên trong",
        "4. Hướng hành động gợi mở",
        "5. Kết quả & Triển vọng tiềm năng",
    ],
}

VIP_TOPIC_META = {
    "love": {
        "label": "Tình cảm & Các mối quan hệ",
        "position_hints": [
            "Trạng thái cảm xúc và sự kết nối hiện tại trong mối quan hệ",
            "Nỗi lo, kỳ vọng hoặc rào cản giao tiếp đang tồn tại",
            "Giá trị tình cảm và nhu cầu sâu thẳm bên trong bạn",
            "Cách lắng nghe, sẻ chia hoặc thiết lập ranh giới lành mạnh",
            "Hướng chuyển biến tiềm năng khi bạn chủ động nuôi dưỡng kết nối",
        ],
        "closing_question": "Trong mối quan hệ bạn đang nghĩ tới, điều chân thật nhất bạn mong được lắng nghe và thấu hiểu là gì?",
    },
    "career": {
        "label": "Công việc & Định hướng sự nghiệp",
        "position_hints": [
            "Bức tranh hiện tại về công việc, học tập và nhịp độ của bạn",
            "Áp lực, điểm nghẽn hoặc nỗi băn khoăn đang cản trở hiệu suất",
            "Thế mạnh cốt lõi và kinh nghiệm bạn đã tích lũy được",
            "Bước đi thực tế bạn có thể thử nghiệm trong thời gian gần",
            "Triển vọng phát triển nếu bạn giữ được sự tập trung và cân bằng",
        ],
        "closing_question": "Một bước tiến nhỏ nhưng rõ ràng nhất bạn có thể thực hiện cho công việc trong tuần này là gì?",
    },
    "growth": {
        "label": "Phát triển bản thân & Nội tâm",
        "position_hints": [
            "Giai đoạn trưởng thành và trạng thái nội tâm hiện tại của bạn",
            "Thói quen cũ hoặc niềm tin giới hạn đang cần được nhận diện",
            "Nội lực, sự kiên cường và trí tuệ sẵn có trong chính bạn",
            "Thực hành nhỏ giúp bạn chăm sóc và nâng đỡ bản thân mỗi ngày",
            "Phiên bản vững vàng và cởi mở hơn mà bạn đang hướng tới",
        ],
        "closing_question": "Nếu nhìn lại hành trình vừa qua bằng sự bao dung, bạn muốn ghi nhận bản thân vì điều gì nhất?",
    },
}


def _build_five_card_synthesis(cards: List[Dict[str, Any]], topic_key: str, question: Optional[str]) -> str:
    topic_label = VIP_TOPIC_META[topic_key]["label"]
    elements = [c.get("element", "Không khí") for c in cards]
    dominant_element = max(set(elements), key=elements.count)
    element_notes = {
        "Lửa": "Năng lượng Lửa nổi bật cho thấy động lực hành động, nhiệt huyết và khát khao tạo bước chuyển rõ rệt.",
        "Nước": "Năng lượng Nước nổi bật nhấn mạnh vai trò của cảm xúc, sự đồng cảm và việc lắng nghe trực giác nội tâm.",
        "Không khí": "Năng lượng Không khí nổi bật gợi mở sự sáng suốt, đối thoại cởi mở và cách nhìn khách quan trước quyết định.",
        "Đất": "Năng lượng Đất nổi bật hướng bạn về tính thực tế, sự kiên nhẫn và việc xây dựng nền tảng bền vững từng bước.",
    }

    c1, c2, c3, c4, c5 = cards
    q_intro = f'Liên hệ với băn khoăn của bạn ("{question}"), ' if question else ""

    return (
        f"{q_intro}Trải bài 5 lá cho chủ đề {topic_label} mở ra một mạch chiêm nghiệm liền mạch: "
        f"bắt đầu từ trạng thái của {c1['name_vi']} ở hiện tại, đối diện với thách thức mang sắc thái {c2['name_vi']}. "
        f"Điểm tựa quan trọng nhất nằm ở nguồn lực nội tại từ {c3['name_vi']}, giúp bạn chuyển hóa góc nhìn và tiến tới "
        f"hướng hành động gợi mở bởi {c4['name_vi']}. Khi kết nối cả bốn mảnh ghép này, lá {c5['name_vi']} ở vị trí cuối "
        f"phản chiếu triển vọng về {', '.join(c5['keywords'][:2]).lower()}. "
        f"{element_notes.get(dominant_element, '')}"
    )


@router.post("/reading", response_model=TarotReadingResponse)
def draw_reading(req: TarotReadingRequest):
    """Draw 1 or 3 distinct Tarot cards for free self-reflection and personal inquiry."""
    if req.reading_type == "five":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Trải bài chuyên sâu 5 lá là tính năng VIP. Vui lòng sử dụng gói VIP tại /vip.",
        )

    num_cards = 3 if req.reading_type == "three" else 1
    selected_cards = random.sample(TAROT_DECK, num_cards)

    labels = POSITION_LABELS.get(req.reading_type, ["Góc nhìn phản chiếu"])

    cards_with_position = []
    for idx, c in enumerate(selected_cards):
        pos_label = labels[idx] if idx < len(labels) else f"Vị trí {idx + 1}"
        cards_with_position.append({
            **c,
            "position": pos_label,
        })

    reading_id = str(ObjectId())
    now = datetime.utcnow()

    return TarotReadingResponse(
        id=reading_id,
        reading_type=req.reading_type,
        question=req.question,
        cards=cards_with_position,
        reflection_guidance="Bạn có thể dùng thông điệp của lá bài như một lời gợi mở để suy nghĩ về cảm xúc và lựa chọn của mình.",
        disclaimer="Nội dung Tarot mang tính chất giải trí và gợi mở chiêm nghiệm cá nhân, KHÔNG PHẢI là chẩn đoán y khoa hay tiên tri.",
        created_at=now,
        is_premium=False,
    )


@router.post("/vip-reading", response_model=TarotReadingResponse)
async def draw_vip_five_card_reading(
    req: TarotReadingRequest,
    current_user: MongoUser = Depends(require_vip),
):
    """VIP-only 5-card distinct deep spread by topic with synthesis and reflection prompt."""
    topic_key = (req.topic or "growth").strip().lower()
    if topic_key not in VIP_TOPIC_META:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Chủ đề không hợp lệ. Vui lòng chọn: love (Tình cảm), career (Công việc), hoặc growth (Phát triển bản thân).",
        )

    topic_meta = VIP_TOPIC_META[topic_key]
    selected_cards = random.sample(TAROT_DECK, 5)
    labels = POSITION_LABELS["five"]

    cards_with_position = []
    for idx, c in enumerate(selected_cards):
        cards_with_position.append({
            **c,
            "position": labels[idx],
            "position_meaning": topic_meta["position_hints"][idx],
        })

    synthesis = _build_five_card_synthesis(cards_with_position, topic_key, req.question)
    reading_id = str(ObjectId())
    now = datetime.utcnow()

    return TarotReadingResponse(
        id=reading_id,
        reading_type="five",
        question=req.question,
        topic=topic_key,
        topic_label_vi=topic_meta["label"],
        cards=cards_with_position,
        synthesis=synthesis,
        advanced_interpretation=synthesis,
        reflection_guidance=topic_meta["closing_question"],
        disclaimer="Trải bài Tarot chuyên sâu mang tính chất giải trí và gợi mở tự suy ngẫm, hoàn toàn độc lập với điểm sàng lọc tâm lý và KHÔNG PHẢI chẩn đoán y khoa.",
        created_at=now,
        is_premium=True,
    )


@router.post("/history", status_code=status.HTTP_201_CREATED)
async def save_tarot_reading(
    req: TarotSaveRequest,
    current_user: MongoUser = Depends(get_current_user),
):
    """Save Tarot reading to MongoDB Atlas for the authenticated user."""
    if req.reading_type == "five" and not is_user_vip_active(current_user.raw_is_vip, current_user.vip_expires_at):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Chỉ thành viên VIP mới có thể lưu trải bài chuyên sâu 5 lá.",
        )

    db = MongoDBManager.get_db()
    now = datetime.utcnow()
    synthesis_text = req.synthesis or req.advanced_interpretation

    doc = {
        "user_id": current_user.id,
        "reading_type": req.reading_type,
        "question": req.question,
        "topic": req.topic,
        "topic_label_vi": VIP_TOPIC_META.get(req.topic or "", {}).get("label") if req.topic else None,
        "cards": req.cards,
        "synthesis": synthesis_text,
        "advanced_interpretation": synthesis_text,
        "is_premium": req.reading_type == "five",
        "reflection_guidance": req.reflection_guidance or "Bạn có thể dùng thông điệp của lá bài như một lời gợi mở để suy nghĩ về cảm xúc và lựa chọn của mình.",
        "disclaimer": "Nội dung Tarot mang tính chất giải trí và gợi mở chiêm nghiệm cá nhân, KHÔNG PHẢI là chẩn đoán y khoa hay tiên tri.",
        "created_at": now,
    }

    result = await db.tarot_readings.insert_one(doc)

    return {
        "message": "Đã lưu trải bài vào lịch sử chiêm nghiệm.",
        "id": str(result.inserted_id),
        "created_at": now.isoformat(),
    }


@router.get("/history", response_model=List[TarotReadingResponse])
async def get_tarot_history(
    current_user: MongoUser = Depends(get_current_user),
):
    """Retrieve saved Tarot readings for the authenticated user from MongoDB Atlas."""
    db = MongoDBManager.get_db()
    cursor = db.tarot_readings.find({"user_id": current_user.id}).sort("created_at", -1).limit(20)
    docs = await cursor.to_list(length=20)

    out = []
    for d in docs:
        out.append(
            TarotReadingResponse(
                id=str(d["_id"]),
                reading_type=d.get("reading_type", "single"),
                question=d.get("question"),
                topic=d.get("topic"),
                topic_label_vi=d.get("topic_label_vi"),
                cards=d.get("cards", []),
                synthesis=d.get("synthesis") or d.get("advanced_interpretation"),
                advanced_interpretation=d.get("advanced_interpretation") or d.get("synthesis"),
                is_premium=bool(d.get("is_premium", d.get("reading_type") == "five")),
                reflection_guidance=d.get("reflection_guidance", ""),
                disclaimer=d.get("disclaimer", ""),
                created_at=d.get("created_at", datetime.utcnow()),
            )
        )
    return out


# ============================================================
# ANONYMOUS GUEST DAILY 1-CARD TAROT (PUBLIC, SERVER-TRACKED)
# ============================================================

DAILY_TAROT_DISCLAIMER = (
    "Thông điệp Tarot chỉ mang tính chất chiêm nghiệm cá nhân và thư giãn tinh thần, "
    "KHÔNG PHẢI công cụ chẩn đoán, đánh giá bệnh tâm lý hay thay thế tư vấn y khoa."
)


@router.get("/daily/status")
async def get_daily_tarot_status(request: Request, response: Response):
    """Return server-authoritative daily Tarot draw quota in Asia/Ho_Chi_Minh timezone."""
    today_vn = get_vn_date_str()
    reset_at = get_vn_next_reset_iso()
    auth_user = await _get_optional_authenticated_user(request)

    if auth_user is not None:
        return {
            "is_authenticated": True,
            "is_vip": auth_user["is_vip"],
            "daily_limit": None,
            "draws_used": 0,
            "remaining_draws": None,
            "date_vn": today_vn,
            "timezone": "Asia/Ho_Chi_Minh",
            "reset_at": reset_at,
            "last_card": None,
            "disclaimer": DAILY_TAROT_DISCLAIMER,
        }

    session_id = _get_or_issue_guest_session(request, response)
    db = MongoDBManager.get_db()
    usage = await db.guest_tarot_usage.find_one({"session_id": session_id, "date_vn": today_vn})

    draws_used = int(usage.get("draws_used", 0)) if usage else 0
    remaining = max(0, DAILY_GUEST_LIMIT - draws_used)
    cards_drawn = usage.get("cards_drawn", []) if usage else []
    last_card = cards_drawn[-1] if cards_drawn else None

    return {
        "is_authenticated": False,
        "is_vip": False,
        "daily_limit": DAILY_GUEST_LIMIT,
        "draws_used": draws_used,
        "remaining_draws": remaining,
        "date_vn": today_vn,
        "timezone": "Asia/Ho_Chi_Minh",
        "reset_at": reset_at,
        "last_card": last_card,
        "disclaimer": DAILY_TAROT_DISCLAIMER,
    }


@router.post("/daily/draw")
async def draw_daily_guest_tarot(request: Request, response: Response):
    """Draw 1 daily Tarot card.
    - Guests: strictly limited to 3 draws/day (Asia/Ho_Chi_Minh), enforced atomically in MongoDB via HttpOnly guest session.
    - Authenticated users: unlimited daily 1-card reflection draws.
    """
    today_vn = get_vn_date_str()
    reset_at = get_vn_next_reset_iso()
    now_utc = datetime.utcnow()
    auth_user = await _get_optional_authenticated_user(request)

    chosen = random.choice(TAROT_DECK)
    drawn_card = {
        **chosen,
        "position": "Thông điệp Tarot hôm nay",
        "drawn_at": now_utc.isoformat(),
    }

    if auth_user is not None:
        return {
            "card": drawn_card,
            "is_authenticated": True,
            "is_vip": auth_user["is_vip"],
            "daily_limit": None,
            "draws_used": 0,
            "remaining_draws": None,
            "date_vn": today_vn,
            "timezone": "Asia/Ho_Chi_Minh",
            "reset_at": reset_at,
            "disclaimer": DAILY_TAROT_DISCLAIMER,
        }

    session_id = _get_or_issue_guest_session(request, response)
    db = MongoDBManager.get_db()

    # Step 1: Ensure today's usage document exists safely under concurrency
    try:
        await db.guest_tarot_usage.update_one(
            {"session_id": session_id, "date_vn": today_vn},
            {
                "$setOnInsert": {
                    "session_id": session_id,
                    "date_vn": today_vn,
                    "draws_used": 0,
                    "cards_drawn": [],
                    "created_at": now_utc,
                }
            },
            upsert=True,
        )
    except DuplicateKeyError:
        pass

    # Step 2: Atomically increment only when draws_used < DAILY_GUEST_LIMIT (3)
    updated = await db.guest_tarot_usage.find_one_and_update(
        {
            "session_id": session_id,
            "date_vn": today_vn,
            "draws_used": {"$lt": DAILY_GUEST_LIMIT},
        },
        {
            "$inc": {"draws_used": 1},
            "$push": {"cards_drawn": drawn_card},
            "$set": {"updated_at": now_utc},
        },
        return_document=ReturnDocument.AFTER,
    )

    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={
                "code": "DAILY_LIMIT_REACHED",
                "message": "Bạn đã sử dụng hết 3 lượt rút Tarot miễn phí hôm nay. Đăng nhập hoặc tạo tài khoản miễn phí để tiếp tục khám phá!",
                "daily_limit": DAILY_GUEST_LIMIT,
                "draws_used": DAILY_GUEST_LIMIT,
                "remaining_draws": 0,
                "date_vn": today_vn,
                "timezone": "Asia/Ho_Chi_Minh",
                "reset_at": reset_at,
            },
        )

    draws_used = int(updated.get("draws_used", 1))
    remaining = max(0, DAILY_GUEST_LIMIT - draws_used)

    return {
        "card": drawn_card,
        "is_authenticated": False,
        "is_vip": False,
        "daily_limit": DAILY_GUEST_LIMIT,
        "draws_used": draws_used,
        "remaining_draws": remaining,
        "date_vn": today_vn,
        "timezone": "Asia/Ho_Chi_Minh",
        "reset_at": reset_at,
        "disclaimer": DAILY_TAROT_DISCLAIMER,
    }
