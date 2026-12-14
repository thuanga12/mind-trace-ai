"""Unified Professional Chat Extensions.

Extends the EXISTING `consultation_conversations` & `consultation_messages` system
(never creates a second chat system) with:
1. Authenticated Cloudinary Image Messaging (up to 5 images/msg, <= 5 MB/image, zero base64 in DB)
2. Idempotent Heart Reactions (❤️) on text, image, Tarot spread, and Numerology report messages
3. Explicit Read Receipts (conversation_read_receipts cursor + active-tab IntersectionObserver ack)
4. Complete 78-Card Tarot Spreads in Chat (server CSPRNG, immutable drawn cards)
5. Pythagorean Numerology Reports in Chat (explicit consent, deterministic math, privacy delete)
6. Batch-loaded paginated timeline (4 constant SQL queries — zero N+1)
"""

from datetime import datetime, timezone
import logging
from typing import Any, Dict, List, Literal, Optional, Tuple
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.deps import get_current_user, get_db, MongoUser
from app.models.pg.schema import (
    PGChatNumerologyReport,
    PGConsultationConversation,
    PGConsultationMessage,
    PGConversationReadReceipt,
    PGMessageAttachment,
    PGMessageReaction,
    PGProfessional,
    PGTarotSpread,
    PGTarotSpreadCard,
)
from app.services.image_service import CloudinaryImageService, validate_and_sanitize_image
from app.services.numerology_engine import compute_full_numerology_report
from app.services.tarot_deck_78 import (
    CARD_BY_CODE,
    FULL_78_CARDS,
    SPREAD_TEMPLATES,
    draw_unique_cards,
    ensure_tarot_deck_seeded,
)

logger = logging.getLogger(__name__)

router = APIRouter(tags=["Professional Chat Upgrades"])

MAX_CHAT_IMAGE_BYTES = 5 * 1024 * 1024  # 5 MB
MAX_IMAGES_PER_MESSAGE = 5


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _assert_conversation_member(
    db: Session,
    conversation_id: str,
    current_user: MongoUser,
) -> Tuple[PGConsultationConversation, str]:
    """Verify current_user is strictly the USER or linked PROFESSIONAL of this conversation."""
    conv = (
        db.query(PGConsultationConversation)
        .filter(PGConsultationConversation.id == conversation_id)
        .first()
    )
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy phòng trò chuyện.")

    if conv.user_id == current_user.id:
        return conv, "USER"

    pro = db.query(PGProfessional).filter(PGProfessional.id == conv.professional_id).first()
    if pro and pro.user_id == current_user.id:
        return conv, "PROFESSIONAL"

    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Bạn không có quyền truy cập phòng trò chuyện này.",
    )


def _sign_attachment_urls(att: PGMessageAttachment) -> Tuple[Optional[str], Optional[str]]:
    """Generate signed authenticated Cloudinary thumbnail & full URLs without ever logging them."""
    if not CloudinaryImageService.is_configured():
        return None, None
    ver = int(att.cloudinary_version) if att.cloudinary_version and att.cloudinary_version.isdigit() else None
    thumb = CloudinaryImageService.generate_signed_thumbnail_url(att.cloudinary_public_id, version=ver, width=480)
    full = CloudinaryImageService.generate_signed_url(att.cloudinary_public_id, version=ver)
    return thumb, full


def _serialize_attachment(att: PGMessageAttachment, include_urls: bool = True) -> Dict[str, Any]:
    thumb_url, full_url = _sign_attachment_urls(att) if include_urls else (None, None)
    return {
        "id": att.id,
        "message_id": att.message_id,
        "mime_type": att.mime_type,
        "file_size": att.file_size,
        "width": att.width,
        "height": att.height,
        "thumbnail_url": thumb_url,
        "full_url": full_url,
        "url_endpoint": f"/api/v1/consultation-chat/rooms/{att.conversation_id}/attachments/{att.id}/url",
        "created_at": att.created_at.isoformat() if att.created_at else None,
    }


def _serialize_spread(spread: PGTarotSpread, cards: List[PGTarotSpreadCard]) -> Dict[str, Any]:
    drawn_cards = []
    for sc in sorted(cards, key=lambda x: x.position_index):
        meta = CARD_BY_CODE.get(sc.card_code, {})
        drawn_cards.append(
            {
                "position_index": sc.position_index,
                "position_label": sc.position_label,
                "card_code": sc.card_code,
                "name": meta.get("name", sc.card_code),
                "name_vi": meta.get("name_vi", sc.card_code),
                "arcana_type": meta.get("arcana_type", "MAJOR"),
                "suit": meta.get("suit"),
                "rank_number": meta.get("rank_number", 0),
                "rank_label": meta.get("rank_label", ""),
                "image_key": meta.get("image_key", ""),
                "keywords": meta.get("keywords", []),
                "is_reversed": bool(sc.is_reversed),
                "upright_meaning": meta.get("upright_meaning", ""),
                "reversed_meaning": meta.get("reversed_meaning", ""),
                "active_meaning": meta.get("reversed_meaning", "") if sc.is_reversed else meta.get("upright_meaning", ""),
                "drawn_at": sc.drawn_at.isoformat() if sc.drawn_at else None,
            }
        )
    return {
        "id": spread.id,
        "conversation_id": spread.conversation_id,
        "spread_type": spread.spread_type,
        "title": spread.title,
        "question": spread.question,
        "positions": spread.positions_json or [],
        "allow_user_draw": bool(spread.allow_user_draw),
        "status": spread.status,
        "interpretation": spread.interpretation,
        "cards": drawn_cards,
        "created_at": spread.created_at.isoformat() if spread.created_at else None,
    }


# ============================================================
# SCHEMAS
# ============================================================

class RichChatMessageCreate(BaseModel):
    content: str = Field("", max_length=2000)
    attachment_ids: List[str] = Field(default_factory=list, max_length=MAX_IMAGES_PER_MESSAGE)


class ReactionCreate(BaseModel):
    reaction_type: Literal["HEART"] = "HEART"


class ReadReceiptAck(BaseModel):
    last_read_message_id: str = Field(..., min_length=1, max_length=64)


class TarotSpreadCreate(BaseModel):
    spread_type: Literal["ONE_CARD", "THREE_CARD", "FIVE_CARD", "CUSTOM"] = "THREE_CARD"
    title: Optional[str] = Field(None, max_length=180)
    question: Optional[str] = Field(None, max_length=500)
    positions: Optional[List[str]] = Field(None, max_length=10)
    allow_user_draw: bool = True


class TarotInterpretationUpdate(BaseModel):
    interpretation: str = Field(..., min_length=1, max_length=4000)


class ChatNumerologyCreate(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=160)
    birth_date: str = Field(..., min_length=8, max_length=16)  # YYYY-MM-DD
    target_year: Optional[int] = Field(None, ge=1900, le=2100)
    consent_granted: bool = False
    interpretation: Optional[str] = Field(None, max_length=4000)


# ============================================================
# 1. COMPLETE 78-CARD TAROT DECK CATALOG ENDPOINT
# ============================================================

@router.get("/tarot/deck-78")
def get_full_78_tarot_deck(db: Session = Depends(get_db)):
    deck = ensure_tarot_deck_seeded(db)
    return {
        "deck_code": deck.code,
        "deck_name": deck.name,
        "license_info": deck.license_info,
        "total_cards": len(FULL_78_CARDS),
        "major_count": sum(1 for c in FULL_78_CARDS if c["arcana_type"] == "MAJOR"),
        "minor_count": sum(1 for c in FULL_78_CARDS if c["arcana_type"] == "MINOR"),
        "cards": FULL_78_CARDS,
    }


# ============================================================
# 2. BATCH-LOADED ENRICHED TIMELINE (ZERO N+1)
# ============================================================

@router.get("/consultation-chat/rooms/{conversation_id}/timeline")
def get_enriched_chat_timeline(
    conversation_id: str,
    limit: int = Query(50, ge=1, le=100),
    before_id: Optional[str] = Query(None),
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv, caller_role = _assert_conversation_member(db, conversation_id, current_user)

    msg_q = db.query(PGConsultationMessage).filter(PGConsultationMessage.conversation_id == conv.id)
    if before_id:
        ref = (
            db.query(PGConsultationMessage)
            .filter(PGConsultationMessage.id == before_id, PGConsultationMessage.conversation_id == conv.id)
            .first()
        )
        if ref:
            msg_q = msg_q.filter(PGConsultationMessage.created_at < ref.created_at)

    # Fetch newest `limit` messages, then reverse into chronological order
    rows = msg_q.order_by(PGConsultationMessage.created_at.desc()).limit(limit).all()
    rows.reverse()
    msg_ids = [m.id for m in rows]

    # Batch load attachments (1 query)
    att_map: Dict[str, List[Dict[str, Any]]] = {}
    if msg_ids:
        atts = (
            db.query(PGMessageAttachment)
            .filter(PGMessageAttachment.message_id.in_(msg_ids))
            .order_by(PGMessageAttachment.created_at.asc())
            .all()
        )
        for a in atts:
            att_map.setdefault(a.message_id, []).append(_serialize_attachment(a, include_urls=True))

    # Batch load reactions (1 query)
    react_map: Dict[str, List[PGMessageReaction]] = {}
    if msg_ids:
        reacts = db.query(PGMessageReaction).filter(PGMessageReaction.message_id.in_(msg_ids)).all()
        for r in reacts:
            react_map.setdefault(r.message_id, []).append(r)

    # Batch load read receipts for this conversation (1 query)
    receipts = (
        db.query(PGConversationReadReceipt)
        .filter(PGConversationReadReceipt.conversation_id == conv.id)
        .all()
    )
    peer_receipt = next((rc for rc in receipts if rc.user_id != current_user.id), None)

    # Active pending Tarot spreads (awaiting draw)
    pending_spreads_raw = (
        db.query(PGTarotSpread)
        .filter(
            PGTarotSpread.conversation_id == conv.id,
            PGTarotSpread.status.in_(["SHUFFLING", "AWAITING_DRAW"]),
        )
        .order_by(PGTarotSpread.created_at.desc())
        .limit(5)
        .all()
    )
    pending_spreads = [_serialize_spread(sp, []) for sp in pending_spreads_raw]

    messages_out = []
    for m in rows:
        m_reacts = react_map.get(m.id, [])
        heart_users = [r.user_id for r in m_reacts if r.reaction_type == "HEART"]
        is_seen = bool(m.is_read)
        if not is_seen and peer_receipt and m.sender_id == current_user.id and m.created_at and peer_receipt.last_read_at:
            m_ts = m.created_at if m.created_at.tzinfo else m.created_at.replace(tzinfo=timezone.utc)
            p_ts = peer_receipt.last_read_at if peer_receipt.last_read_at.tzinfo else peer_receipt.last_read_at.replace(tzinfo=timezone.utc)
            if m_ts <= p_ts:
                is_seen = True

        messages_out.append(
            {
                "id": m.id,
                "conversation_id": m.conversation_id,
                "sender_id": m.sender_id,
                "sender_role": m.sender_role,
                "sender_name": m.sender_name,
                "content": m.content,
                "message_type": m.message_type or "TEXT",
                "metadata": m.metadata_json,
                "attachments": att_map.get(m.id, []),
                "heart_count": len(heart_users),
                "user_reacted": current_user.id in heart_users,
                "is_read": is_seen,
                "status": "SEEN" if is_seen else "SENT",
                "created_at": m.created_at.isoformat() if m.created_at else None,
            }
        )

    return {
        "conversation_id": conv.id,
        "caller_role": caller_role,
        "messages": messages_out,
        "pending_spreads": pending_spreads,
        "peer_last_read_message_id": peer_receipt.last_read_message_id if peer_receipt else None,
        "peer_last_read_at": peer_receipt.last_read_at.isoformat() if peer_receipt and peer_receipt.last_read_at else None,
    }


# ============================================================
# 3. IMAGE MESSAGING (AUTHENTICATED CLOUDINARY, MAX 5 IMAGES, 5MB)
# ============================================================

@router.post("/consultation-chat/rooms/{conversation_id}/attachments", status_code=status.HTTP_201_CREATED)
async def upload_chat_image_attachment(
    conversation_id: str,
    file: UploadFile = File(...),
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv, _ = _assert_conversation_member(db, conversation_id, current_user)
    raw = await file.read()
    sanitized, meta = validate_and_sanitize_image(raw, filename=file.filename or "", max_bytes=MAX_CHAT_IMAGE_BYTES)
    uploaded = CloudinaryImageService.upload_private_chat_image(
        sanitized, conversation_id=conv.id, uploader_id=current_user.id
    )

    att = PGMessageAttachment(
        message_id=None,
        conversation_id=conv.id,
        uploader_id=current_user.id,
        cloudinary_public_id=uploaded["public_id"],
        cloudinary_version=uploaded.get("version"),
        resource_type="image",
        mime_type="image/webp",
        file_size=int(uploaded.get("bytes") or meta["bytes"]),
        width=uploaded.get("width") or meta["width"],
        height=uploaded.get("height") or meta["height"],
    )
    db.add(att)
    db.commit()
    db.refresh(att)
    return _serialize_attachment(att, include_urls=True)


@router.get("/consultation-chat/rooms/{conversation_id}/attachments/{attachment_id}/url")
def get_signed_chat_attachment_url(
    conversation_id: str,
    attachment_id: str,
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv, _ = _assert_conversation_member(db, conversation_id, current_user)
    att = (
        db.query(PGMessageAttachment)
        .filter(PGMessageAttachment.id == attachment_id, PGMessageAttachment.conversation_id == conv.id)
        .first()
    )
    if not att:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy ảnh đính kèm.")
    thumb, full = _sign_attachment_urls(att)
    return {"id": att.id, "thumbnail_url": thumb, "full_url": full}


@router.delete("/consultation-chat/rooms/{conversation_id}/attachments/{attachment_id}")
def delete_orphan_chat_attachment(
    conversation_id: str,
    attachment_id: str,
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv, _ = _assert_conversation_member(db, conversation_id, current_user)
    att = (
        db.query(PGMessageAttachment)
        .filter(
            PGMessageAttachment.id == attachment_id,
            PGMessageAttachment.conversation_id == conv.id,
            PGMessageAttachment.uploader_id == current_user.id,
        )
        .first()
    )
    if not att:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy ảnh nháp.")
    if att.message_id is not None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Không thể xóa ảnh đã gắn vào tin nhắn.")

    CloudinaryImageService.delete_image(att.cloudinary_public_id, delivery_type="authenticated")
    db.delete(att)
    db.commit()
    return {"deleted": True, "id": attachment_id}


@router.post("/consultation-chat/rooms/{conversation_id}/messages-rich", status_code=status.HTTP_201_CREATED)
def send_rich_chat_message(
    conversation_id: str,
    payload: RichChatMessageCreate,
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv, caller_role = _assert_conversation_member(db, conversation_id, current_user)
    clean_text = (payload.content or "").strip()
    att_ids = list(dict.fromkeys(payload.attachment_ids))[:MAX_IMAGES_PER_MESSAGE]

    if not clean_text and not att_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Vui lòng nhập nội dung tin nhắn hoặc đính kèm ít nhất 1 hình ảnh.",
        )

    attachments: List[PGMessageAttachment] = []
    if att_ids:
        attachments = (
            db.query(PGMessageAttachment)
            .filter(
                PGMessageAttachment.id.in_(att_ids),
                PGMessageAttachment.conversation_id == conv.id,
                PGMessageAttachment.uploader_id == current_user.id,
                PGMessageAttachment.message_id.is_(None),
            )
            .all()
        )
        if len(attachments) != len(att_ids):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Một hoặc nhiều ảnh đính kèm không hợp lệ hoặc đã được sử dụng.",
            )

    now = _utc_now()
    msg_type = "IMAGE" if attachments else "TEXT"
    msg = PGConsultationMessage(
        conversation_id=conv.id,
        sender_id=current_user.id,
        sender_role=caller_role,
        sender_name=current_user.full_name or current_user.email,
        content=clean_text,
        message_type=msg_type,
        is_read=False,
        created_at=now,
    )
    db.add(msg)
    db.flush()

    for att in attachments:
        att.message_id = msg.id

    conv.last_message_at = now
    conv.updated_at = now
    db.commit()
    db.refresh(msg)

    return {
        "id": msg.id,
        "conversation_id": conv.id,
        "sender_id": msg.sender_id,
        "sender_role": msg.sender_role,
        "sender_name": msg.sender_name,
        "content": msg.content,
        "message_type": msg.message_type,
        "metadata": msg.metadata_json,
        "attachments": [_serialize_attachment(a, include_urls=True) for a in attachments],
        "heart_count": 0,
        "user_reacted": False,
        "is_read": False,
        "status": "SENT",
        "created_at": msg.created_at.isoformat() if msg.created_at else None,
    }


# ============================================================
# 4. HEART REACTIONS (IDEMPOTENT, CONVERSATION-SCOPED)
# ============================================================

@router.post("/consultation-chat/messages/{message_id}/reactions")
def add_message_reaction(
    message_id: str,
    payload: ReactionCreate,
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    msg = db.query(PGConsultationMessage).filter(PGConsultationMessage.id == message_id).first()
    if not msg:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy tin nhắn.")
    _assert_conversation_member(db, msg.conversation_id, current_user)

    existing = (
        db.query(PGMessageReaction)
        .filter(
            PGMessageReaction.message_id == msg.id,
            PGMessageReaction.user_id == current_user.id,
            PGMessageReaction.reaction_type == payload.reaction_type,
        )
        .first()
    )
    if not existing:
        try:
            db.add(
                PGMessageReaction(
                    message_id=msg.id,
                    user_id=current_user.id,
                    reaction_type=payload.reaction_type,
                )
            )
            db.commit()
        except IntegrityError:
            db.rollback()

    total = (
        db.query(PGMessageReaction)
        .filter(PGMessageReaction.message_id == msg.id, PGMessageReaction.reaction_type == "HEART")
        .count()
    )
    return {"message_id": msg.id, "reaction_type": "HEART", "heart_count": total, "user_reacted": True}


@router.delete("/consultation-chat/messages/{message_id}/reactions")
def remove_message_reaction(
    message_id: str,
    reaction_type: Literal["HEART"] = Query("HEART"),
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    msg = db.query(PGConsultationMessage).filter(PGConsultationMessage.id == message_id).first()
    if not msg:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy tin nhắn.")
    _assert_conversation_member(db, msg.conversation_id, current_user)

    # Strictly deletes ONLY current_user's own reaction
    (
        db.query(PGMessageReaction)
        .filter(
            PGMessageReaction.message_id == msg.id,
            PGMessageReaction.user_id == current_user.id,
            PGMessageReaction.reaction_type == reaction_type,
        )
        .delete()
    )
    db.commit()

    total = (
        db.query(PGMessageReaction)
        .filter(PGMessageReaction.message_id == msg.id, PGMessageReaction.reaction_type == "HEART")
        .count()
    )
    return {"message_id": msg.id, "reaction_type": reaction_type, "heart_count": total, "user_reacted": False}


@router.get("/consultation-chat/messages/{message_id}/reactions")
def get_message_reactions(
    message_id: str,
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    msg = db.query(PGConsultationMessage).filter(PGConsultationMessage.id == message_id).first()
    if not msg:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy tin nhắn.")
    _assert_conversation_member(db, msg.conversation_id, current_user)

    reacts = (
        db.query(PGMessageReaction)
        .filter(PGMessageReaction.message_id == msg.id, PGMessageReaction.reaction_type == "HEART")
        .all()
    )
    user_ids = [r.user_id for r in reacts]
    return {
        "message_id": msg.id,
        "heart_count": len(user_ids),
        "user_reacted": current_user.id in user_ids,
        "reactor_ids": user_ids,
    }


# ============================================================
# 5. EXPLICIT READ RECEIPTS (ACTIVE TAB + VIEWPORT ACK)
# ============================================================

@router.post("/consultation-chat/rooms/{conversation_id}/read")
def acknowledge_conversation_read(
    conversation_id: str,
    payload: ReadReceiptAck,
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv, _ = _assert_conversation_member(db, conversation_id, current_user)
    target_msg = (
        db.query(PGConsultationMessage)
        .filter(
            PGConsultationMessage.id == payload.last_read_message_id,
            PGConsultationMessage.conversation_id == conv.id,
        )
        .first()
    )
    if not target_msg:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy tin nhắn để xác nhận đã xem.")

    now = _utc_now()
    receipt = (
        db.query(PGConversationReadReceipt)
        .filter(
            PGConversationReadReceipt.conversation_id == conv.id,
            PGConversationReadReceipt.user_id == current_user.id,
        )
        .first()
    )
    if receipt:
        receipt.last_read_message_id = target_msg.id
        receipt.last_read_at = now
    else:
        db.add(
            PGConversationReadReceipt(
                conversation_id=conv.id,
                user_id=current_user.id,
                last_read_message_id=target_msg.id,
                last_read_at=now,
            )
        )

    # Batch-mark peer messages up to target_msg.created_at as read
    (
        db.query(PGConsultationMessage)
        .filter(
            PGConsultationMessage.conversation_id == conv.id,
            PGConsultationMessage.sender_id != current_user.id,
            PGConsultationMessage.is_read.is_(False),
            PGConsultationMessage.created_at <= target_msg.created_at,
        )
        .update({"is_read": True, "read_at": now}, synchronize_session=False)
    )
    db.commit()
    return {
        "conversation_id": conv.id,
        "user_id": current_user.id,
        "last_read_message_id": target_msg.id,
        "last_read_at": now.isoformat(),
    }


# ============================================================
# 6. 78-CARD TAROT SPREADS IN PROFESSIONAL CHAT
# ============================================================

@router.post("/consultation-chat/rooms/{conversation_id}/tarot/spreads", status_code=status.HTTP_201_CREATED)
def create_in_chat_tarot_spread(
    conversation_id: str,
    payload: TarotSpreadCreate,
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv, caller_role = _assert_conversation_member(db, conversation_id, current_user)
    if caller_role != "PROFESSIONAL":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Chỉ Reader mới có thể khởi tạo lượt trải bài Tarot trong phiên chat.",
        )

    ensure_tarot_deck_seeded(db)

    if payload.spread_type == "CUSTOM":
        positions = [p.strip() for p in (payload.positions or []) if p.strip()]
        if not positions or len(positions) > 10:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Custom Spread cần từ 1 đến 10 tên vị trí lá bài.",
            )
        title = (payload.title or f"Trải bài tùy chỉnh ({len(positions)} lá)").strip()
    else:
        tpl = SPREAD_TEMPLATES[payload.spread_type]
        positions = list(tpl["positions"])
        title = (payload.title or tpl["title"]).strip()

    spread = PGTarotSpread(
        conversation_id=conv.id,
        initiator_id=current_user.id,
        initiator_role=caller_role,
        target_user_id=conv.user_id,
        spread_type=payload.spread_type,
        title=title,
        question=(payload.question or "").strip() or None,
        positions_json=positions,
        allow_user_draw=payload.allow_user_draw,
        status="AWAITING_DRAW",
    )
    db.add(spread)
    db.commit()
    db.refresh(spread)
    return _serialize_spread(spread, [])


@router.post("/consultation-chat/rooms/{conversation_id}/tarot/spreads/{spread_id}/draw")
def draw_in_chat_tarot_spread(
    conversation_id: str,
    spread_id: str,
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv, caller_role = _assert_conversation_member(db, conversation_id, current_user)
    spread = (
        db.query(PGTarotSpread)
        .filter(PGTarotSpread.id == spread_id, PGTarotSpread.conversation_id == conv.id)
        .first()
    )
    if not spread:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy lượt trải bài.")

    if caller_role == "USER" and not spread.allow_user_draw:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Reader đang đặt chế độ tự rút bài cho lượt trải này.",
        )

    existing_cards = (
        db.query(PGTarotSpreadCard)
        .filter(PGTarotSpreadCard.spread_id == spread.id)
        .order_by(PGTarotSpreadCard.position_index.asc())
        .all()
    )
    # Immutable once revealed — prevents duplicate draws or tampering
    if spread.status in ("REVEALED", "COMPLETED") and existing_cards:
        return _serialize_spread(spread, existing_cards)

    positions: List[str] = list(spread.positions_json or ["Thông điệp trọng tâm"])
    drawn = draw_unique_cards(count=len(positions), allow_reversed=True)
    now = _utc_now()

    created_cards: List[PGTarotSpreadCard] = []
    for idx, (pos_label, card) in enumerate(zip(positions, drawn)):
        sc = PGTarotSpreadCard(
            spread_id=spread.id,
            position_index=idx,
            position_label=pos_label,
            card_code=card["code"],
            is_reversed=bool(card["is_reversed"]),
            drawn_by_id=current_user.id,
            drawn_at=now,
        )
        db.add(sc)
        created_cards.append(sc)

    spread.status = "REVEALED"
    spread.updated_at = now
    db.flush()

    spread_payload = _serialize_spread(spread, created_cards)
    card_summary = ", ".join(
        f"{c['name_vi']} ({'Ngược' if c['is_reversed'] else 'Xuôi'})" for c in spread_payload["cards"]
    )
    msg = PGConsultationMessage(
        conversation_id=conv.id,
        sender_id=current_user.id,
        sender_role=caller_role,
        sender_name=current_user.full_name or current_user.email,
        content=f"🃏 {spread.title}: {card_summary}",
        message_type="TAROT_SPREAD",
        metadata_json={"spread": spread_payload},
        is_read=False,
        created_at=now,
    )
    db.add(msg)
    db.flush()
    spread.message_id = msg.id
    conv.last_message_at = now
    conv.updated_at = now
    db.commit()
    return spread_payload


@router.patch("/consultation-chat/rooms/{conversation_id}/tarot/spreads/{spread_id}/interpretation")
def update_tarot_spread_interpretation(
    conversation_id: str,
    spread_id: str,
    payload: TarotInterpretationUpdate,
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv, caller_role = _assert_conversation_member(db, conversation_id, current_user)
    if caller_role != "PROFESSIONAL":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Chỉ Reader mới có thể cập nhật lời giải nghĩa.")

    spread = (
        db.query(PGTarotSpread)
        .filter(PGTarotSpread.id == spread_id, PGTarotSpread.conversation_id == conv.id)
        .first()
    )
    if not spread:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy lượt trải bài.")

    spread.interpretation = payload.interpretation.strip()
    spread.status = "COMPLETED"
    spread.updated_at = _utc_now()

    cards = (
        db.query(PGTarotSpreadCard)
        .filter(PGTarotSpreadCard.spread_id == spread.id)
        .order_by(PGTarotSpreadCard.position_index.asc())
        .all()
    )
    spread_payload = _serialize_spread(spread, cards)
    if spread.message_id:
        msg = db.query(PGConsultationMessage).filter(PGConsultationMessage.id == spread.message_id).first()
        if msg:
            msg.metadata_json = {"spread": spread_payload}

    db.commit()
    return spread_payload


# ============================================================
# 7. PYTHAGOREAN NUMEROLOGY IN PROFESSIONAL CHAT
# ============================================================

@router.post("/consultation-chat/rooms/{conversation_id}/numerology/report", status_code=status.HTTP_201_CREATED)
def create_in_chat_numerology_report(
    conversation_id: str,
    payload: ChatNumerologyCreate,
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv, caller_role = _assert_conversation_member(db, conversation_id, current_user)
    if not payload.consent_granted:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cần có sự đồng ý rõ ràng (consent_granted=true) trước khi tính và lưu báo cáo Thần số học trong phiên chat.",
        )

    try:
        report_data = compute_full_numerology_report(
            full_name=payload.full_name,
            birth_date_str=payload.birth_date,
            target_year=payload.target_year,
        )
    except ValueError as ve:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(ve))

    now = _utc_now()
    rec = PGChatNumerologyReport(
        conversation_id=conv.id,
        requester_id=current_user.id,
        subject_user_id=conv.user_id,
        consent_granted=True,
        full_name_used=report_data["input_full_name"],
        birth_date_used=report_data["birth_date"],
        target_year=report_data["target_year"],
        result_json=report_data,
        interpretation=(payload.interpretation or "").strip() or None,
        created_at=now,
    )
    db.add(rec)
    db.flush()

    msg_payload = {
        "report_id": rec.id,
        "report": report_data,
        "interpretation": rec.interpretation,
        "deleted": False,
    }
    msg = PGConsultationMessage(
        conversation_id=conv.id,
        sender_id=current_user.id,
        sender_role=caller_role,
        sender_name=current_user.full_name or current_user.email,
        content=(
            f"🔢 Báo cáo Thần số học Pythagorean — Số Đường Đời {report_data['life_path_number']} • "
            f"Sứ Mệnh {report_data['expression_number']} • Năm cá nhân {report_data['personal_year_number']}"
        ),
        message_type="NUMEROLOGY_REPORT",
        metadata_json=msg_payload,
        is_read=False,
        created_at=now,
    )
    db.add(msg)
    db.flush()
    rec.message_id = msg.id
    conv.last_message_at = now
    conv.updated_at = now
    db.commit()

    return {
        "id": rec.id,
        "message_id": msg.id,
        "conversation_id": conv.id,
        "report": report_data,
        "interpretation": rec.interpretation,
        "created_at": now.isoformat(),
    }


@router.delete("/consultation-chat/rooms/{conversation_id}/numerology/reports/{report_id}")
def delete_in_chat_numerology_report(
    conversation_id: str,
    report_id: str,
    current_user: MongoUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv, _ = _assert_conversation_member(db, conversation_id, current_user)
    rec = (
        db.query(PGChatNumerologyReport)
        .filter(PGChatNumerologyReport.id == report_id, PGChatNumerologyReport.conversation_id == conv.id)
        .first()
    )
    if not rec:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy báo cáo Thần số học.")

    rec.deleted_at = _utc_now()
    rec.full_name_used = "[Đã xóa theo yêu cầu quyền riêng tư]"
    rec.birth_date_used = "REDACTED"
    rec.result_json = {"deleted": True}
    if rec.message_id:
        msg = db.query(PGConsultationMessage).filter(PGConsultationMessage.id == rec.message_id).first()
        if msg:
            msg.content = "🔒 Báo cáo Thần số học đã được xóa theo chính sách quyền riêng tư."
            msg.metadata_json = {"report_id": rec.id, "deleted": True}
    db.commit()
    return {"deleted": True, "id": report_id}
