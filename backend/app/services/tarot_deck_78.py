"""Complete 78-Card Rider-Waite-Smith Tarot Deck & CSPRNG Spread Engine.

- 22 Major Arcana (0 The Fool .. 21 The World)
- 56 Minor Arcana (4 Suits x 14 Ranks: Ace..Ten, Page, Knight, Queen, King)
- All artwork mapped via verified public-domain / self-rendered SVG card keys (no unverified external URLs).
- Backend-only CSPRNG (secrets.SystemRandom) prevents client-side card tampering.
"""

import secrets
from typing import Any, Dict, List, Optional, Sequence
from sqlalchemy.orm import Session

from app.models.pg.schema import PGTarotCard, PGTarotDeck

_RNG = secrets.SystemRandom()

DECK_CODE = "rws_standard_78"
DECK_NAME = "Rider-Waite-Smith Standard (78 Lá)"
DECK_LICENSE = "Rider-Waite-Smith (1909 Public Domain Structure) + Self-Rendered Calm SVG Cards"

MAJOR_ARCANA_DATA = [
    (0, "The Fool", "Kẻ Khờ", ["khởi đầu", "tự do", "niềm tin"], "Khởi đầu mới đầy hứng khởi, bước đi với tâm thế cởi mở và tin tưởng vào hành trình phía trước.", "Do dự, thiếu chuẩn bị hoặc hành động vội vàng chưa cân nhắc kỹ rủi ro."),
    (1, "The Magician", "Nhà Ảo Thuật", ["ý chí", "sáng tạo", "nguồn lực"], "Bạn đang nắm đủ nguồn lực và năng lực để biến ý tưởng thành hiện thực một cách chủ động.", "Năng lượng bị phân tán, thiếu tập trung hoặc chưa tin vào khả năng của bản thân."),
    (2, "The High Priestess", "Nữ Tư Tế", ["trực giác", "tĩnh lặng", "nội tâm"], "Hãy lắng nghe trực giác sâu bên trong và quan sát trong sự tĩnh lặng trước khi quyết định.", "Bỏ qua tiếng nói nội tâm, giữ bí mật gây áp lực hoặc thiếu sự rõ ràng."),
    (3, "The Empress", "Nữ Hoàng", ["nuôi dưỡng", "sáng tạo", "trù phú"], "Giai đoạn nuôi dưỡng bản thân, cảm nhận sự đủ đầy, ấm áp và sức sáng tạo tự nhiên.", "Quá chăm lo cho người khác mà quên bản thân, hoặc cảm thấy bế tắc sáng tạo."),
    (4, "The Emperor", "Hoàng Đế", ["cấu trúc", "ổn định", "kỷ luật"], "Thiết lập trật tự, ranh giới rõ ràng và nền tảng vững chắc giúp bạn an tâm tiến bước.", "Cứng nhắc, kiểm soát quá mức hoặc thiếu cấu trúc rõ ràng trong kế hoạch."),
    (5, "The Hierophant", "Giáo Hoàng", ["truyền thống", "học hỏi", "giá trị"], "Tìm thấy sự định hướng từ tri thức bền vững, người cố vấn hoặc các giá trị cốt lõi của bạn.", "Muốn phá vỡ khuôn mẫu cũ, tự tìm con đường riêng phù hợp hơn với bản thân."),
    (6, "The Lovers", "Tình Nhân", ["hài hòa", "lựa chọn", "kết nối"], "Sự đồng điệu chân thành và lựa chọn xuất phát từ giá trị thật của trái tim.", "Mâu thuẫn nội tâm, chần chừ trước một quyết định quan trọng hoặc lệch nhịp kết nối."),
    (7, "The Chariot", "Cỗ Xe", ["quyết tâm", "tiến bước", "làm chủ"], "Tiến về phía trước bằng ý chí rõ ràng, cân bằng tốt các lực kéo trái chiều.", "Mất phương hướng tạm thời, vội vã hoặc cố gắng kiểm soát điều ngoài tầm tay."),
    (8, "Strength", "Sức Mạnh", ["can đảm", "dịu dàng", "kiên cường"], "Sức mạnh nội tâm đến từ sự điềm tĩnh, lòng trắc ẩn và khả năng tự điều tiết cảm xúc.", "Tự nghi ngờ bản thân, kiệt sức cảm xúc hoặc phản ứng thiếu kiên nhẫn."),
    (9, "The Hermit", "Ẩn Sĩ", ["chiêm nghiệm", "tĩnh tâm", "soi sáng"], "Khoảng lặng cần thiết để quay vào bên trong, soi chiếu câu hỏi quan trọng của riêng bạn.", "Thu mình quá lâu dẫn đến cảm giác cô đơn hoặc né tránh đối diện vấn đề."),
    (10, "Wheel of Fortune", "Bánh Xe Số Phận", ["chu kỳ", "chuyển biến", "cơ hội"], "Một bước ngoặt tự nhiên đang mở ra; đón nhận sự thay đổi với tâm thế linh hoạt.", "Kháng cự sự thay đổi hoặc cảm giác lặp lại một khuôn mẫu cũ cần điều chỉnh."),
    (11, "Justice", "Công Lý", ["công bằng", "minh bạch", "trách nhiệm"], "Nhìn nhận sự việc khách quan, trung thực với bản thân và chịu trách nhiệm cho lựa chọn.", "Tránh né sự thật, thiếu cân bằng hoặc tự phán xét bản thân quá khắt khe."),
    (12, "The Hanged Man", "Người Treo Ngược", ["góc nhìn mới", "tạm dừng", "buông thả"], "Tạm dừng lại một nhịp để nhìn vấn đề từ góc độ hoàn toàn mới thay vì cố ép kết quả.", "Trì hoãn kéo dài, cảm giác mắc kẹt hoặc hy sinh không cần thiết."),
    (13, "Death", "Chuyển Hóa", ["khép lại", "tái sinh", "buông bỏ"], "Khép lại một chương cũ đã hoàn thành vai trò để nhường chỗ cho sự tái sinh mới mẻ.", "Ngại buông bỏ thói quen cũ khiến quá trình chuyển hóa diễn ra chậm hơn."),
    (14, "Temperance", "Tiết Độ", ["cân bằng", "chữa lành", "kiên nhẫn"], "Hòa hợp giữa lý trí và cảm xúc, tiến từng bước điều độ mang lại sự bình an bền vững.", "Mất cân bằng nhịp sống, nóng vội hoặc cực đoan trong cảm xúc."),
    (15, "The Devil", "Ràng Buộc", ["nhận diện", "thói quen", "tự do"], "Nhận ra những ràng buộc vô hình, kỳ vọng hoặc thói quen đang tiêu hao năng lượng của bạn.", "Bắt đầu tháo gỡ ràng buộc, lấy lại quyền chủ động và giải phóng bản thân."),
    (16, "The Tower", "Tòa Tháp", ["thức tỉnh", "đột phá", "sự thật"], "Sự thay đổi bất ngờ giúp phá bỏ nền tảng không còn vững chắc để xây lại chân thật hơn.", "Cố níu giữ cấu trúc cũ hoặc đang trì hoãn một thay đổi tất yếu."),
    (17, "The Star", "Ngôi Sao", ["hy vọng", "bình yên", "cảm hứng"], "Ánh sáng hy vọng, sự phục hồi dịu dàng và niềm tin mới sau giai đoạn nhiều thử thách.", "Tạm thời cạn cảm hứng hoặc cần nhắc nhở bản thân nuôi lại niềm tin."),
    (18, "The Moon", "Mặt Trăng", ["tiềm thức", "giấc mơ", "mơ hồ"], "Cảm xúc và trực giác sâu sắc đang trỗi dậy; hãy bước chậm để phân biệt thực tế và nỗi lo.", "Màn sương dần tan, những điều mập mờ bắt đầu sáng tỏ hơn."),
    (19, "The Sun", "Mặt Trời", ["rạng rỡ", "niềm vui", "rõ ràng"], "Năng lượng ấm áp, minh bạch, niềm vui chân thành và sự tự tin tỏa sáng.", "Niềm vui tạm thời bị che khuất bởi sự mệt mỏi hoặc kỳ vọng quá cao."),
    (20, "Judgement", "Phán Xét", ["thức tỉnh", "đánh giá", "đổi mới"], "Khoảnh khắc nhìn lại hành trình đã qua, tha thứ cho quá khứ và bước sang tầm cao mới.", "Tự phê bình quá mức hoặc chần chừ trước lời kêu gọi thay đổi."),
    (21, "The World", "Thế Giới", ["hoàn thiện", "trọn vẹn", "thành tựu"], "Hoàn thành trọn vẹn một chu kỳ quan trọng, cảm nhận sự hài hòa và sẵn sàng cho hành trình mới.", "Còn một vài mảnh ghép cuối cần khép lại để hoàn tất trọn vẹn."),
]

SUIT_META = {
    "WANDS": {
        "vi": "Gậy",
        "element": "Lửa",
        "theme": "đam mê, hành động, sáng tạo và ý chí",
    },
    "CUPS": {
        "vi": "Cốc",
        "element": "Nước",
        "theme": "cảm xúc, kết nối, trực giác và sự thấu cảm",
    },
    "SWORDS": {
        "vi": "Kiếm",
        "element": "Khí",
        "theme": "tư duy, giao tiếp, sự rõ ràng và thử thách trí tuệ",
    },
    "PENTACLES": {
        "vi": "Tiền",
        "element": "Đất",
        "theme": "công việc, nền tảng thực tế, sức khỏe và nguồn lực",
    },
}

MINOR_RANKS = [
    (1, "Ace", "Át", ["khởi nguồn", "tiềm năng"], "Một hạt giống năng lượng mới về {theme} đang nảy mầm rõ nét.", "Tiềm năng về {theme} còn đang ấp ủ, cần thêm thời gian để định hình."),
    (2, "Two", "Hai", ["lựa chọn", "cân nhắc"], "Giai đoạn cân bằng, lập kế hoạch hoặc đứng trước hai hướng đi liên quan đến {theme}.", "Sự phân vân hoặc thiếu đồng bộ trong quyết định liên quan đến {theme}."),
    (3, "Three", "Ba", ["mở rộng", "hợp tác"], "Những tín hiệu tiến triển ban đầu và sự cộng hưởng tích cực trong {theme}.", "Cần điều chỉnh lại nhịp hợp tác hoặc kỳ vọng trong {theme}."),
    (4, "Four", "Bốn", ["ổn định", "tạm nghỉ"], "Khoảng dừng vững vàng giúp củng cố nền tảng và nghỉ ngơi về {theme}.", "Cảm giác trì trệ hoặc giữ chặt sự an toàn khiến {theme} khó chuyển động."),
    (5, "Five", "Năm", ["thử thách", "cọ xát"], "Một thử thách ngắn hạn trong {theme} giúp bạn nhận rõ điều gì thực sự quan trọng.", "Bắt đầu vượt qua căng thẳng, học được bài học và tìm lại nhịp cân bằng trong {theme}."),
    (6, "Six", "Sáu", ["hài hòa", "ghi nhận"], "Sự chuyển biến thuận lợi, chia sẻ hài hòa và ghi nhận tiến bộ về {theme}.", "Cần xem lại sự cân bằng cho - nhận hoặc kỳ vọng công nhận trong {theme}."),
    (7, "Seven", "Bảy", ["kiên định", "đánh giá"], "Giữ vững lập trường, kiên trì bảo vệ giá trị và đánh giá chiến lược về {theme}.", "Mệt mỏi khi phải phòng thủ quá lâu; hãy chọn lọc điều đáng giữ trong {theme}."),
    (8, "Eight", "Tám", ["tập trung", "chuyển động"], "Nhịp độ tập trung cao, rèn luyện đều đặn mang lại tiến triển rõ rệt về {theme}.", "Cảm giác vội vã, quá tải hoặc cần sắp xếp lại thứ tự ưu tiên trong {theme}."),
    (9, "Nine", "Chín", ["bền bỉ", "trưởng thành"], "Đứng gần đích với sự vững vàng, tự chủ và kinh nghiệm tích lũy về {theme}.", "Căng thẳng tích tụ hoặc quá cảnh giác; hãy cho phép mình thả lỏng một chút."),
    (10, "Ten", "Mười", ["hoàn tất", "trọn vẹn"], "Đỉnh điểm của một chu kỳ về {theme}, mang lại bài học sâu sắc hoặc thành quả trọn vẹn.", "Nhận ra cần san sẻ gánh nặng và buông bớt áp lực không cần thiết trong {theme}."),
    (11, "Page", "Tiểu Đồng", ["tò mò", "tin mới"], "Tinh thần học hỏi cởi mở, thông điệp mới hoặc bước thử nghiệm đầu tiên về {theme}.", "Thiếu tự tin khi bắt đầu hoặc ý tưởng về {theme} chưa đi kèm hành động cụ thể."),
    (12, "Knight", "Hiệp Sĩ", ["hành động", "nhiệt huyết"], "Nguồn năng lượng chuyển động mạnh mẽ, chủ động theo đuổi mục tiêu về {theme}.", "Hành động hơi vội vàng hoặc thiếu kiên nhẫn; nên giảm tốc để quan sát kỹ hơn."),
    (13, "Queen", "Nữ Hoàng", ["chín chắn", "nuôi dưỡng"], "Sự trưởng thành, tinh tế, thấu hiểu sâu sắc và dẫn dắt dịu dàng trong {theme}.", "Cần chăm sóc lại năng lượng nội tâm để tránh quá nhạy cảm hoặc kiểm soát trong {theme}."),
    (14, "King", "Nhà Vua", ["làm chủ", "bản lĩnh"], "Bản lĩnh vững vàng, tầm nhìn rõ ràng và khả năng điều phối chín chắn trong {theme}.", "Cẩn trọng với sự cứng nhắc hoặc áp lực phải luôn hoàn hảo trong {theme}."),
]


def build_full_78_deck() -> List[Dict[str, Any]]:
    """Return the complete deterministic list of 78 Rider-Waite-Smith cards."""
    cards: List[Dict[str, Any]] = []

    # 22 Major Arcana
    for num, name_en, name_vi, keywords, upright, reversed_m in MAJOR_ARCANA_DATA:
        slug = name_en.lower().replace(" ", "_")
        code = f"major_{num:02d}_{slug}"
        cards.append(
            {
                "code": code,
                "name": name_en,
                "name_vi": name_vi,
                "arcana_type": "MAJOR",
                "suit": None,
                "rank_number": num,
                "rank_label": f"Major {num}",
                "image_key": f"tarot/rws/{code}",
                "keywords": keywords,
                "upright_meaning": upright,
                "reversed_meaning": reversed_m,
            }
        )

    # 56 Minor Arcana (4 suits x 14 ranks)
    for suit_code, meta in SUIT_META.items():
        suit_title = suit_code.capitalize()
        for rank_num, rank_en, rank_vi, kw, up_tpl, rev_tpl in MINOR_RANKS:
            code = f"minor_{suit_code.lower()}_{rank_num:02d}_{rank_en.lower()}"
            name_en = f"{rank_en} of {suit_title}"
            name_vi = f"{rank_vi} {meta['vi']}"
            cards.append(
                {
                    "code": code,
                    "name": name_en,
                    "name_vi": name_vi,
                    "arcana_type": "MINOR",
                    "suit": suit_code,
                    "rank_number": rank_num,
                    "rank_label": rank_en,
                    "image_key": f"tarot/rws/{code}",
                    "keywords": kw + [meta["vi"].lower(), meta["element"].lower()],
                    "upright_meaning": up_tpl.format(theme=meta["theme"]),
                    "reversed_meaning": rev_tpl.format(theme=meta["theme"]),
                }
            )

    return cards


FULL_78_CARDS: List[Dict[str, Any]] = build_full_78_deck()
CARD_BY_CODE: Dict[str, Dict[str, Any]] = {c["code"]: c for c in FULL_78_CARDS}

SPREAD_TEMPLATES: Dict[str, Dict[str, Any]] = {
    "ONE_CARD": {
        "title": "Trải bài 1 lá — Thông điệp trọng tâm",
        "positions": ["Thông điệp trọng tâm hôm nay"],
    },
    "THREE_CARD": {
        "title": "Trải bài 3 lá — Quá khứ • Hiện tại • Hướng mở",
        "positions": ["Quá khứ / Bối cảnh", "Hiện tại / Năng lượng chính", "Hướng mở / Gợi ý tiếp theo"],
    },
    "FIVE_CARD": {
        "title": "Trải bài 5 lá — Toàn cảnh vấn đề",
        "positions": [
            "Tình huống hiện tại",
            "Yếu tố ảnh hưởng ẩn",
            "Thử thách cần lưu ý",
            "Điểm tựa / Nguồn lực",
            "Gợi mở định hướng",
        ],
    },
}


def ensure_tarot_deck_seeded(db: Session) -> PGTarotDeck:
    """Idempotently seed the 78-card Rider-Waite-Smith deck into PostgreSQL/SQLite."""
    deck = db.query(PGTarotDeck).filter(PGTarotDeck.code == DECK_CODE).first()
    if not deck:
        deck = PGTarotDeck(
            code=DECK_CODE,
            name=DECK_NAME,
            description="Bộ bài Tarot 78 lá chuẩn Rider-Waite-Smith (22 Ẩn Chính + 56 Ẩn Phụ).",
            license_info=DECK_LICENSE,
            card_count=78,
        )
        db.add(deck)
        db.flush()

    existing_codes = {
        row[0] for row in db.query(PGTarotCard.code).filter(PGTarotCard.deck_id == deck.id).all()
    }
    missing = [c for c in FULL_78_CARDS if c["code"] not in existing_codes]
    if missing:
        for c in missing:
            db.add(
                PGTarotCard(
                    deck_id=deck.id,
                    code=c["code"],
                    name=c["name"],
                    name_vi=c["name_vi"],
                    arcana_type=c["arcana_type"],
                    suit=c["suit"],
                    rank_number=c["rank_number"],
                    rank_label=c["rank_label"],
                    image_key=c["image_key"],
                    keywords_json=c["keywords"],
                    upright_meaning=c["upright_meaning"],
                    reversed_meaning=c["reversed_meaning"],
                )
            )
        db.commit()
    return deck


def draw_unique_cards(
    count: int,
    exclude_codes: Optional[Sequence[str]] = None,
    allow_reversed: bool = True,
) -> List[Dict[str, Any]]:
    """Cryptographically shuffle remaining deck and draw `count` unique cards."""
    excluded = set(exclude_codes or [])
    pool = [c for c in FULL_78_CARDS if c["code"] not in excluded]
    if count < 1 or count > len(pool):
        raise ValueError(f"Không thể rút {count} lá từ {len(pool)} lá còn lại trong bộ bài.")
    shuffled = list(pool)
    _RNG.shuffle(shuffled)
    picked = shuffled[:count]
    result: List[Dict[str, Any]] = []
    for card in picked:
        is_rev = bool(_RNG.choice([True, False])) if allow_reversed else False
        result.append(
            {
                **card,
                "is_reversed": is_rev,
                "active_meaning": card["reversed_meaning"] if is_rev else card["upright_meaning"],
            }
        )
    return result
