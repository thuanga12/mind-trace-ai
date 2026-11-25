from datetime import datetime, date
import re
from typing import List, Optional, Tuple
from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, status

from app.core.deps import get_current_user, require_vip, MongoUser
from app.core.mongodb import MongoDBManager
from app.schemas.schemas import (
    NumerologyCalculateRequest,
    NumerologyCalculateResponse,
    NumerologySaveRequest,
    NumerologyAdvancedRequest,
    NumerologyAdvancedResponse,
)

router = APIRouter(prefix="/numerology", tags=["Numerology Self-Exploration"])

NUMEROLOGY_PROFILES = {
    1: {
        "meaning": "Con số của người tiên phong, tính tự chủ cao, khả năng lãnh đạo, quyết đoán và ý chí kiến tạo.",
        "strengths": ["Quyết đoán", "Độc lập tự chủ", "Sáng tạo đổi mới", "Khát khao dẫn đầu"],
        "growths": ["Học cách lắng nghe và kiên nhẫn", "Tránh áp đặt ý kiến cá nhân", "Cân bằng giữa tự chủ và gắn kết"],
        "questions": ["Dự định can đảm nào bạn đang ấp ủ bắt đầu nhưng vẫn còn ngần ngại?"],
    },
    2: {
        "meaning": "Con số của sự hòa ái, trực giác nhạy bén, khả năng lắng nghe, thấu cảm và xây dựng quan hệ hợp tác.",
        "strengths": ["Lắng nghe thấu cảm", "Ngoại giao khéo léo", "Hài hòa", "Trực giác tinh tế"],
        "growths": ["Thiết lập ranh giới cảm xúc rõ ràng", "Tin tưởng vào giá trị của chính mình", "Tránh nhượng bộ thái quá"],
        "questions": ["Bạn có đang hy sinh nhu cầu cảm xúc của mình để làm hài lòng người khác không?"],
    },
    3: {
        "meaning": "Con số của sự truyền cảm hứng, tính biểu đạt nghệ thuật, tư duy tích cực và năng lượng lan tỏa ấm áp.",
        "strengths": ["Giao tiếp cuốn hút", "Sáng tạo phong phú", "Lạc quan", "Truyền động lực"],
        "growths": ["Tập trung năng lượng tránh phân tán", "Quản lý cảm xúc thăng trầm", "Kiên định hoàn thành mục tiêu"],
        "questions": ["Ý tưởng sáng tạo nào đang thôi thúc bạn chia sẻ với thế giới xung quanh?"],
    },
    4: {
        "meaning": "Con số của sự vững vàng, kỷ luật, tổ chức logic, xây dựng nền tảng bền bỉ và đáng tin cậy.",
        "strengths": ["Đáng tin cậy", "Tỉ mỉ & cẩn trọng", "Tổ chức khoa học", "Kiên định"],
        "growths": ["Linh hoạt thích ứng với thay đổi", "Thả lỏng sự cầu toàn", "Mở lòng đón nhận góc nhìn mới"],
        "questions": ["Thói quen lành mạnh nào có thể giúp bạn cảm thấy an tâm và vững chãi hơn mỗi ngày?"],
    },
    5: {
        "meaning": "Con số của tự do, khám phá, thích nghi linh hoạt, trải nghiệm phong phú và đổi mới không ngừng.",
        "strengths": ["Thích ứng nhanh", "Năng động", "Yêu tự do", "Khả năng kết nối đa dạng"],
        "growths": ["Xây dựng tính kỷ luật tự giác", "Tránh nóng vội bốc đồng", "Học cách cam kết lâu dài"],
        "questions": ["Trải nghiệm mới nào có thể mở rộng thế giới quan và cảm xúc của bạn lúc này?"],
    },
    6: {
        "meaning": "Con số của tình yêu thương, lòng trắc ẩn, chăm sóc gia đình, tinh thần trách nhiệm và phụng sự cộng đồng.",
        "strengths": ["Giàu lòng trắc ẩn", "Trách nhiệm cao", "Nuôi dưỡng chăm sóc", "Bảo vệ hòa khí"],
        "growths": ["Học cách yêu thương bản thân trước", "Tránh kiểm soát hay lo lắng thái quá", "Buông bỏ kỳ vọng hoàn hảo"],
        "questions": ["Bạn đã dành đủ sự chăm sóc và dịu dàng cho chính bản thân mình hôm nay chưa?"],
    },
    7: {
        "meaning": "Con số của nhà tư tưởng, người tìm kiếm chiều sâu nội tâm, chân lý, tri thức tinh thần và sự tĩnh lặng.",
        "strengths": ["Phân tích sâu sắc", "Trực giác nhạy bén", "Trí tuệ minh triết", "Tự nhận thức cao"],
        "growths": ["Mở lòng kết nối cảm xúc với mọi người", "Tránh tự cô lập quá mức", "Học cách tin tưởng"],
        "questions": ["Khoảng lặng tĩnh tâm gần đây đã đem lại cho bạn nhận thức sâu sắc nào về bản thân?"],
    },
    8: {
        "meaning": "Con số của sự tự tin, năng lực điều hành, tầm nhìn chiến lược, khả năng kiến tạo thành tựu và làm chủ nguồn lực.",
        "strengths": ["Tầm nhìn bao quát", "Năng lực thực thi mạnh mẽ", "Quyết đoán", "Thực tế"],
        "growths": ["Cân bằng giữa công việc và đời sống tinh thần", "Nuôi dưỡng sự khiêm nhường", "Tránh kiểm soát cực đoan"],
        "questions": ["Thành tựu nào có ý nghĩa thực sự với bạn ngoài những thước đo vật chất bên ngoài?"],
    },
    9: {
        "meaning": "Con số của lòng nhân đạo, lý tưởng cao cả, sự bao dung, trí tuệ toàn diện và phụng sự nhân loại.",
        "strengths": ["Bao dung rộng lượng", "Nhân đạo", "Trực giác nghệ thuật", "Tấm lòng sẻ chia"],
        "growths": ["Học cách buông bỏ quá khứ", "Chấp nhận thực tế khi sự việc không như kỳ vọng", "Bảo vệ năng lượng cá nhân"],
        "questions": ["Điều gì bạn cần tha thứ hoặc buông bỏ để nhẹ lòng bước tiếp chặng đường mới?"],
    },
    11: {
        "meaning": "Con số Thầy (Master 11) - Người soi đường trực giác, nhạy cảm tâm linh và truyền cảm hứng thấu suốt.",
        "strengths": ["Trực giác phi thường", "Truyền cảm hứng sâu sắc", "Thấu cảm cao", "Tâm hồn duy mỹ"],
        "growths": ["Quản lý sự quá tải cảm xúc và thần kinh", "Hạ cánh ý tưởng vào thực tế", "Tin tưởng vào trực giác"],
        "questions": ["Thông điệp trực giác nào bạn thường cảm nhận được nhưng còn do dự chưa tin tưởng?"],
    },
    22: {
        "meaning": "Con số Thầy (Master 22) - Nhà kiến tạo vĩ đại, kết hợp lý tưởng phi thường với năng lực thực thi vững chắc.",
        "strengths": ["Tầm nhìn toàn cầu", "Khả năng hiện thực hóa dự án lớn", "Ý chí phi thường", "Kỷ luật thép"],
        "growths": ["Quản lý áp lực trách nhiệm nặng nề", "Kiên nhẫn với từng bước nhỏ", "Tránh đòi hỏi quá khắt khe"],
        "questions": ["Dự án hoặc mục tiêu dài hạn nào bạn muốn để lại như một di sản tích cực cho cộng đồng?"],
    },
    33: {
        "meaning": "Con số Thầy (Master 33) - Năng lượng của tình yêu vô điều kiện, chữa lành và khai sáng lòng từ bi.",
        "strengths": ["Lòng từ bi bao la", "Năng lực chữa lành", "Truyền cảm hứng nhân ái", "Bảo bọc người yếu thế"],
        "growths": ["Tránh tâm lý hy sinh bản thân", "Phân biệt giữa giúp đỡ và gánh vác hộ", "Giữ gìn sự an lạc nội tâm"],
        "questions": ["Bạn có thể lan tỏa sự tử tế và lòng trắc ẩn đến những người xung quanh bằng cách nào hôm nay?"],
    },
}

BIRTH_DAY_MEANINGS = {
    1: "Số ngày sinh 1 cho thấy tố chất chủ động, tư duy độc lập và khả năng tự tạo động lực trong công việc lẫn cuộc sống.",
    2: "Số ngày sinh 2 phản ánh sự tinh tế trong giao tiếp, khả năng thấu hiểu cảm xúc người khác và tạo sự êm ấm trong tập thể.",
    3: "Số ngày sinh 3 mang nét duyên dáng trong cách diễn đạt, trí tưởng tượng sinh động và khả năng truyền năng lượng tích cực.",
    4: "Số ngày sinh 4 nổi bật với sự bền bỉ, thực tế, biết sắp xếp công việc có hệ thống và giữ chữ tín.",
    5: "Số ngày sinh 5 thể hiện tâm hồn ham học hỏi, linh hoạt trước biến đổi và dễ hòa nhập với nhiều môi trường mới.",
    6: "Số ngày sinh 6 nhấn mạnh tinh thần trách nhiệm, sự chu đáo và thiên hướng chăm sóc, nâng đỡ những người xung quanh.",
    7: "Số ngày sinh 7 thiên về chiều sâu tư duy, thích quan sát, phân tích kỹ lưỡng trước khi đưa ra kết luận.",
    8: "Số ngày sinh 8 cho thấy khả năng quản lý nguồn lực, tư duy mục tiêu rõ ràng và sự kiên cường khi đối mặt thử thách.",
    9: "Số ngày sinh 9 gợi lên tấm lòng rộng mở, góc nhìn bao quát và mong muốn đóng góp giá trị có ích cho cộng đồng.",
    11: "Số ngày sinh Master 11 mang trực giác sắc bén và độ nhạy cảm cao với cảm xúc cũng như ý nghĩa sâu xa của trải nghiệm.",
    22: "Số ngày sinh Master 22 kết hợp khả năng lập kế hoạch lớn với tinh thần thực tế để biến ý tưởng dài hạn thành kết quả cụ thể.",
}

PERSONAL_YEAR_MEANINGS = {
    1: "Năm cá nhân số 1 là chu kỳ khởi đầu mới: thích hợp gieo hạt cho mục tiêu mới, thử hướng đi chủ động và định hình lại ưu tiên cá nhân.",
    2: "Năm cá nhân số 2 đề cao sự kiên nhẫn, lắng nghe, hợp tác và chăm chút chất lượng các mối quan hệ thay vì vội vàng bứt phá.",
    3: "Năm cá nhân số 3 khuyến khích bạn thể hiện bản thân, sáng tạo, mở rộng giao lưu và tìm lại niềm vui nhẹ nhàng trong đời sống.",
    4: "Năm cá nhân số 4 tập trung củng cố nền tảng: xây dựng thói quen kỷ luật, sắp xếp lại công việc, sức khỏe và tài chính bền vững.",
    5: "Năm cá nhân số 5 mang hơi thở đổi mới và chuyển dịch: cởi mở với trải nghiệm mới nhưng vẫn giữ điểm neo cân bằng cho bản thân.",
    6: "Năm cá nhân số 6 hướng sự chú ý về gia đình, trách nhiệm yêu thương và nghệ thuật chăm sóc chính mình song hành với người thân.",
    7: "Năm cá nhân số 7 là khoảng lặng chiêm nghiệm, học sâu, tái tạo năng lượng nội tâm và nhìn rõ hơn điều thực sự quan trọng với bạn.",
    8: "Năm cá nhân số 8 nhấn mạnh sự chủ động, thu hoạch thành quả từ nỗ lực trước đó và rèn luyện bản lĩnh quản trị thời gian, nguồn lực.",
    9: "Năm cá nhân số 9 là giai đoạn khép lại một vòng chu kỳ: thanh lọc điều đã cũ, tha thứ, biết ơn bài học và chuẩn bị cho chương mới.",
    11: "Năm cá nhân Master 11 là năm trực giác và nhận thức nội tâm nhạy bén; nên dành thời gian tĩnh lặng để lắng nghe định hướng thật của mình.",
    22: "Năm cá nhân Master 22 mang năng lượng xây dựng dự án dài hạn vững chắc, đòi hỏi sự kiên trì từng bước nhỏ và quản lý căng thẳng tốt.",
}


def validate_birth_date(date_str: str) -> date:
    """Validate birth date format YYYY-MM-DD, calendar existence, >= 1900, and not in the future."""
    date_str = date_str.strip()
    if not re.match(r"^\d{4}-\d{2}-\d{2}$", date_str):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Ngày sinh không hợp lệ. Vui lòng nhập đúng định dạng YYYY-MM-DD (Ví dụ: 1996-08-15).",
        )
    try:
        parsed = datetime.strptime(date_str, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Ngày tháng năm sinh không tồn tại trên lịch (Ví dụ: kiểm tra ngày 29-31 của tháng).",
        )

    today = date.today()
    if parsed.year < 1900:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Năm sinh phải nằm trong khoảng từ 1900 đến {today.year}.",
        )
    if parsed > today:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Ngày sinh không được ở tương lai.",
        )
    return parsed


def _reduce_number(initial_sum: int, keep_masters: Tuple[int, ...] = (11, 22, 33)) -> Tuple[int, List[str]]:
    steps: List[str] = []
    current = initial_sum
    while current not in keep_masters and current >= 10:
        parts = [int(c) for c in str(current)]
        expr = " + ".join(str(p) for p in parts)
        next_sum = sum(parts)
        master_note = " (Con số Master)" if next_sum in keep_masters else ""
        steps.append(f"Rút gọn: {expr} = {next_sum}{master_note}")
        current = next_sum
    return current, steps


def compute_life_path_with_steps(date_str: str):
    """Compute Life Path number using standard reduction and record detailed calculation steps."""
    digits = [int(c) for c in date_str if c.isdigit()]
    digit_sum_expr = " + ".join(str(d) for d in digits)
    initial_sum = sum(digits)

    steps = [f"Bước 1: Tính tổng tất cả chữ số trong ngày sinh: {digit_sum_expr} = {initial_sum}"]

    current = initial_sum
    step_num = 2
    while current not in [11, 22, 33] and current >= 10:
        parts = [int(c) for c in str(current)]
        expr = " + ".join(str(p) for p in parts)
        next_sum = sum(parts)
        is_master = next_sum in [11, 22, 33]
        master_note = " (Con số Master)" if is_master else ""
        steps.append(f"Bước {step_num}: Rút gọn tiếp: {expr} = {next_sum}{master_note}")
        current = next_sum
        step_num += 1

    steps.append(f"Kết luận: Con số Đường đời (Life Path Number) là {current}")
    return current, steps


def compute_birth_day_with_steps(parsed: date) -> Tuple[int, List[str]]:
    """Compute Birth Day Number from day of month (keeping 11 and 22 as master numbers)."""
    day_val = parsed.day
    steps = [f"Ngày sinh dương lịch là ngày {day_val}."]
    if day_val in (11, 22):
        steps.append(f"Giữ nguyên {day_val} (Con số Master).")
        return day_val, steps
    if day_val < 10:
        steps.append(f"Kết luận: Số ngày sinh là {day_val}.")
        return day_val, steps
    reduced, sub_steps = _reduce_number(day_val, keep_masters=(11, 22))
    steps.extend(sub_steps)
    steps.append(f"Kết luận: Số ngày sinh là {reduced}.")
    return reduced, steps


def compute_personal_year_with_steps(parsed: date, analysis_year: int) -> Tuple[int, List[str]]:
    """Compute Personal Year Number = reduce(day digits + month digits + analysis_year digits)."""
    combined_str = f"{parsed.day:02d}{parsed.month:02d}{analysis_year}"
    digits = [int(c) for c in combined_str]
    expr = " + ".join(str(d) for d in digits)
    initial_sum = sum(digits)

    steps = [
        f"Năm đang xét: {analysis_year} (cùng ngày sinh {parsed.day:02d}/{parsed.month:02d}).",
        f"Bước 1: Cộng các chữ số của ngày sinh, tháng sinh và năm {analysis_year}: {expr} = {initial_sum}",
    ]
    reduced, sub_steps = _reduce_number(initial_sum, keep_masters=(11, 22))
    for i, s in enumerate(sub_steps, start=2):
        steps.append(f"Bước {i}: {s}")
    steps.append(f"Kết luận: Năm cá nhân {analysis_year} là số {reduced}.")
    return reduced, steps


@router.post("/calculate", response_model=NumerologyCalculateResponse)
def calculate_numerology(req: NumerologyCalculateRequest):
    """Calculate Pythagorean Life Path number with explicit calculation steps (Free)."""
    validate_birth_date(req.birth_date)

    life_path, steps = compute_life_path_with_steps(req.birth_date)
    profile = NUMEROLOGY_PROFILES.get(life_path, NUMEROLOGY_PROFILES[7])

    return NumerologyCalculateResponse(
        birth_date=req.birth_date,
        full_name=req.full_name,
        life_path_number=life_path,
        calculation_steps=steps,
        life_path_meaning_vi=profile["meaning"],
        strengths_vi=profile["strengths"],
        growth_areas_vi=profile["growths"],
        reflection_questions_vi=profile["questions"],
        disclaimer="Thần số học là công cụ tự khám phá mang tính biểu trưng và giải trí, không phải là đánh giá tâm lý hay chẩn đoán y khoa dựa trên bằng chứng.",
    )


@router.post("/vip-report", response_model=NumerologyAdvancedResponse)
async def calculate_numerology_vip_report(
    req: NumerologyAdvancedRequest,
    current_user: MongoUser = Depends(require_vip),
):
    """
    VIP-only personal numerology report:
    Life Path Number + Birth Day Number + Personal Year Number (for analysis_year / current year),
    with explicit calculation steps and synthesis.
    Never overwrites birth_date in user's profile.
    """
    parsed = validate_birth_date(req.birth_date)
    analysis_year = req.analysis_year or date.today().year

    life_path, life_path_steps = compute_life_path_with_steps(req.birth_date)
    birth_day, birth_day_steps = compute_birth_day_with_steps(parsed)
    personal_year, personal_year_steps = compute_personal_year_with_steps(parsed, analysis_year)

    lp_profile = NUMEROLOGY_PROFILES.get(life_path, NUMEROLOGY_PROFILES[7])
    bd_meaning = BIRTH_DAY_MEANINGS.get(birth_day, BIRTH_DAY_MEANINGS[7])
    py_meaning = PERSONAL_YEAR_MEANINGS.get(personal_year, PERSONAL_YEAR_MEANINGS[7])

    display_name = (req.full_name or current_user.full_name or "Bạn").strip()
    synthesis = (
        f"Báo cáo tổng hợp cho {display_name} trong năm {analysis_year}: "
        f"Con số Đường đời {life_path} định hình xu hướng cốt lõi về {', '.join(lp_profile['strengths'][:2]).lower()}, "
        f"trong khi Số ngày sinh {birth_day} bổ sung nét đặc trưng về cách bạn ứng xử hàng ngày. "
        f"Bước vào Năm cá nhân số {personal_year} (năm {analysis_year}), nhịp năng lượng gợi mở bạn hãy tận dụng "
        f"điểm mạnh sẵn có đồng thời chú ý bài học phát triển: {lp_profile['growths'][0].lower()}. "
        f"Hãy xem đây là bản đồ gợi ý để đặt mục tiêu nhẹ nhàng và quan sát cảm xúc của chính mình."
    )

    combined_steps = (
        ["[1. Số Đường đời]"] + life_path_steps
        + ["[2. Số Ngày sinh]"] + birth_day_steps
        + [f"[3. Năm cá nhân {analysis_year}]"] + personal_year_steps
    )

    reflection_questions = list(lp_profile["questions"]) + [
        f"Trong năm {analysis_year} (Năm cá nhân số {personal_year}), ưu tiên nào sẽ giúp bạn cảm thấy bình an và tiến bộ rõ rệt nhất?",
        f"Bạn có thể kết hợp nét nổi bật của Số ngày sinh {birth_day} vào công việc hoặc mối quan hệ hiện tại bằng cách nào?",
    ]

    return NumerologyAdvancedResponse(
        birth_date=req.birth_date,
        full_name=display_name,
        life_path_number=life_path,
        birth_day_number=birth_day,
        personal_year_number=personal_year,
        analysis_year=analysis_year,
        calculation_steps=combined_steps,
        life_path_steps=life_path_steps,
        birth_day_steps=birth_day_steps,
        personal_year_steps=personal_year_steps,
        life_path_meaning_vi=lp_profile["meaning"],
        birth_day_meaning_vi=bd_meaning,
        personal_year_meaning_vi=py_meaning,
        synthesis_vi=synthesis,
        advanced_interpretation=synthesis,
        strengths_vi=lp_profile["strengths"],
        growth_areas_vi=lp_profile["growths"],
        reflection_questions_vi=reflection_questions,
        is_premium=True,
        disclaimer="Báo cáo Thần số học cá nhân chỉ phục vụ mục đích giải trí và tự suy ngẫm, hoàn toàn độc lập với điểm sàng lọc tâm lý và KHÔNG PHẢI chẩn đoán y khoa.",
        created_at=datetime.utcnow(),
    )


@router.post("/save", status_code=status.HTTP_201_CREATED)
async def save_numerology_result(
    req: NumerologySaveRequest,
    current_user: MongoUser = Depends(get_current_user),
):
    """Save calculation result to MongoDB Atlas only when the user explicitly chooses to save."""
    validate_birth_date(req.birth_date)

    db = MongoDBManager.get_db()
    now = datetime.utcnow()

    doc = {
        "user_id": current_user.id,
        "birth_date": req.birth_date,
        "full_name": req.full_name or current_user.full_name or "Người dùng",
        "life_path_number": req.life_path_number,
        "calculation_steps": req.calculation_steps,
        "life_path_meaning_vi": req.life_path_meaning_vi,
        "strengths_vi": req.strengths_vi,
        "growth_areas_vi": req.growth_areas_vi,
        "reflection_questions_vi": req.reflection_questions_vi,
        "disclaimer": "Thần số học là công cụ tự khám phá mang tính biểu trưng và giải trí, không phải là đánh giá tâm lý hay chẩn đoán y khoa dựa trên bằng chứng.",
        "created_at": now,
    }

    result = await db.numerology_records.insert_one(doc)

    return {
        "message": "Đã lưu kết quả thần số học vào hồ sơ cá nhân thành công.",
        "id": str(result.inserted_id),
        "created_at": now.isoformat(),
    }


@router.get("/history", response_model=List[NumerologyCalculateResponse])
async def get_numerology_history(
    current_user: MongoUser = Depends(get_current_user),
):
    """Retrieve saved numerology calculations for authenticated user from MongoDB Atlas."""
    db = MongoDBManager.get_db()
    cursor = db.numerology_records.find({"user_id": current_user.id}).sort("created_at", -1).limit(20)
    records = await cursor.to_list(length=20)

    out = []
    for r in records:
        out.append(
            NumerologyCalculateResponse(
                id=str(r["_id"]),
                birth_date=r.get("birth_date", ""),
                full_name=r.get("full_name"),
                life_path_number=r.get("life_path_number", 7),
                calculation_steps=r.get("calculation_steps", []),
                life_path_meaning_vi=r.get("life_path_meaning_vi", ""),
                strengths_vi=r.get("strengths_vi", []),
                growth_areas_vi=r.get("growth_areas_vi", []),
                reflection_questions_vi=r.get("reflection_questions_vi", []),
                disclaimer=r.get("disclaimer", ""),
                created_at=r.get("created_at", datetime.utcnow()),
            )
        )
    return out
