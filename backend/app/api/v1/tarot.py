import random
from datetime import datetime
from typing import Any, Dict, List, Optional
from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, status

from app.core.deps import get_current_user, MongoUser
from app.core.mongodb import MongoDBManager
from app.schemas.schemas import TarotReadingRequest, TarotReadingResponse, TarotSaveRequest

router = APIRouter(prefix="/tarot", tags=["Tarot Self-Reflection"])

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
]

POSITION_LABELS = {
    "three": [
        "1. Nền tảng / Trạng thái đã qua",
        "2. Năng lượng & Thách thức hiện tại",
        "3. Lời gợi mở & Xu hướng phát triển",
    ],
    "daily": ["Lá bài ngày hôm nay"],
    "single": ["Góc nhìn phản chiếu"],
}


@router.post("/reading", response_model=TarotReadingResponse)
def draw_reading(req: TarotReadingRequest):
    """Draw 1 or 3 distinct Tarot cards for self-reflection and personal inquiry."""
    num_cards = 3 if req.reading_type == "three" else 1
    # Sample distinct cards from deck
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
    )


@router.post("/history", status_code=status.HTTP_201_CREATED)
async def save_tarot_reading(
    req: TarotSaveRequest,
    current_user: MongoUser = Depends(get_current_user),
):
    """Save Tarot reading to MongoDB Atlas for the authenticated user."""
    db = MongoDBManager.get_db()
    now = datetime.utcnow()

    doc = {
        "user_id": current_user.id,
        "reading_type": req.reading_type,
        "question": req.question,
        "cards": req.cards,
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
                cards=d.get("cards", []),
                reflection_guidance=d.get("reflection_guidance", ""),
                disclaimer=d.get("disclaimer", ""),
                created_at=d.get("created_at", datetime.utcnow()),
            )
        )
    return out
