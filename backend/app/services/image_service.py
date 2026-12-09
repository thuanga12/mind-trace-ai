import io
import logging
import secrets
from typing import Any, Dict, Optional, Tuple
from fastapi import HTTPException, status
from PIL import Image, ImageOps, UnidentifiedImageError

import cloudinary
import cloudinary.uploader
import cloudinary.utils

from app.core.config import settings

logger = logging.getLogger(__name__)

MAX_IMAGES_PER_POST = 3
MAX_IMAGE_SIZE_BYTES = 3 * 1024 * 1024  # 3 MB
MAX_IMAGE_DIMENSION = 1600
ALLOWED_PIL_FORMATS = {"JPEG", "PNG", "WEBP"}
UPLOAD_RATE_LIMIT_MAX = 15
UPLOAD_RATE_LIMIT_WINDOW_MINUTES = 10


def _check_magic_bytes(raw_bytes: bytes) -> bool:
    """Inspect leading magic bytes to ensure file is genuinely JPEG, PNG, or WebP."""
    if len(raw_bytes) < 12:
        return False
    # JPEG: FF D8 FF
    if raw_bytes[:3] == b"\xff\xd8\xff":
        return True
    # PNG: 89 50 4E 47 0D 0A 1A 0A
    if raw_bytes[:8] == b"\x89PNG\r\n\x1a\n":
        return True
    # WebP: RIFF .... WEBP
    if raw_bytes[:4] == b"RIFF" and raw_bytes[8:12] == b"WEBP":
        return True
    return False


def validate_and_sanitize_image(
    raw_bytes: bytes,
    filename: str = "",
    max_bytes: int = MAX_IMAGE_SIZE_BYTES,
) -> Tuple[bytes, Dict[str, Any]]:
    """
    Validate image by file size, magic bytes, and actual Pillow decode.
    Resizes oversized images and strips ALL EXIF/GPS metadata by re-encoding to clean WebP.
    """
    if not raw_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tệp ảnh rỗng. Vui lòng chọn ảnh hợp lệ.",
        )

    if len(raw_bytes) > max_bytes:
        max_mb = round(max_bytes / (1024 * 1024), 1)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Kích thước ảnh vượt quá giới hạn tối đa {max_mb:g} MB.",
        )

    if not _check_magic_bytes(raw_bytes):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Định dạng tệp không hợp lệ. Chỉ chấp nhận ảnh JPG, PNG hoặc WebP thực tế.",
        )

    try:
        # First pass: verify structural integrity
        with Image.open(io.BytesIO(raw_bytes)) as img_verify:
            detected_format = (img_verify.format or "").upper()
            if detected_format not in ALLOWED_PIL_FORMATS:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Định dạng ảnh không được hỗ trợ. Chỉ hỗ trợ JPG, PNG, WebP.",
                )
            img_verify.verify()

        # Second pass: decode, apply orientation, strip EXIF, resize, re-encode to WebP
        with Image.open(io.BytesIO(raw_bytes)) as img:
            img = ImageOps.exif_transpose(img)
            if img.mode in ("RGBA", "LA", "P"):
                clean_img = img.convert("RGBA")
            else:
                clean_img = img.convert("RGB")

            if clean_img.width > MAX_IMAGE_DIMENSION or clean_img.height > MAX_IMAGE_DIMENSION:
                clean_img.thumbnail((MAX_IMAGE_DIMENSION, MAX_IMAGE_DIMENSION), Image.Resampling.LANCZOS)

            output_buffer = io.BytesIO()
            # Saving without exif= parameter guarantees all EXIF/GPS metadata is stripped
            clean_img.save(output_buffer, format="WEBP", quality=82, method=4)
            sanitized_bytes = output_buffer.getvalue()
            width, height = clean_img.size
    except HTTPException:
        raise
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        logger.warning(f"Rejected invalid image '{filename}': {exc}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Không thể đọc nội dung ảnh. Tệp có thể bị hỏng hoặc không phải ảnh JPG/PNG/WebP hợp lệ.",
        )

    return sanitized_bytes, {
        "width": width,
        "height": height,
        "format": "webp",
        "bytes": len(sanitized_bytes),
    }


class CloudinaryImageService:
    """Backend-only Cloudinary integration with authenticated pending assets and public approved assets."""

    @staticmethod
    def is_configured() -> bool:
        return bool(
            settings.CLOUDINARY_CLOUD_NAME
            and settings.CLOUDINARY_API_KEY
            and settings.CLOUDINARY_API_SECRET
        )

    @classmethod
    def _configure(cls) -> None:
        if not cls.is_configured():
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=(
                    "Dịch vụ lưu trữ ảnh Cloudinary chưa được cấu hình. "
                    "Vui lòng thiết lập CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY và CLOUDINARY_API_SECRET trong backend/.env."
                ),
            )
        cloudinary.config(
            cloud_name=settings.CLOUDINARY_CLOUD_NAME,
            api_key=settings.CLOUDINARY_API_KEY,
            api_secret=settings.CLOUDINARY_API_SECRET,
            secure=True,
        )

    @classmethod
    def upload_pending_image(cls, sanitized_bytes: bytes, uploader_id: str) -> Dict[str, Any]:
        """Upload sanitized WebP image as an authenticated (private) Cloudinary asset while post is PENDING."""
        cls._configure()
        folder = f"{settings.CLOUDINARY_FOLDER.rstrip('/')}/pending"
        unique_name = f"u_{uploader_id[:8]}_{secrets.token_hex(8)}"

        result = cloudinary.uploader.upload(
            io.BytesIO(sanitized_bytes),
            folder=folder,
            public_id=unique_name,
            resource_type="image",
            type="authenticated",
            format="webp",
            overwrite=False,
        )

        return {
            "public_id": result["public_id"],
            "version": result.get("version"),
            "format": result.get("format", "webp"),
            "width": result.get("width"),
            "height": result.get("height"),
            "bytes": result.get("bytes"),
            "delivery_type": "authenticated",
        }

    @classmethod
    def generate_signed_url(cls, public_id: str, version: Optional[int] = None) -> str:
        """Generate a signed Cloudinary URL for an authenticated (PENDING/REJECTED) image."""
        cls._configure()
        url, _ = cloudinary.utils.cloudinary_url(
            public_id,
            resource_type="image",
            type="authenticated",
            sign_url=True,
            secure=True,
            version=version,
            transformation=[{"quality": "auto", "fetch_format": "auto"}],
        )
        return url

    @classmethod
    def generate_public_url(cls, public_id: str, version: Optional[int] = None) -> str:
        """Generate an optimized public Cloudinary CDN URL for an APPROVED image."""
        cls._configure()
        url, _ = cloudinary.utils.cloudinary_url(
            public_id,
            resource_type="image",
            type="upload",
            secure=True,
            version=version,
            transformation=[{"quality": "auto", "fetch_format": "auto", "width": 1400, "crop": "limit"}],
        )
        return url

    @classmethod
    def promote_to_public(cls, img_meta: Dict[str, Any]) -> Dict[str, Any]:
        """
        Promote a pending authenticated asset to an optimized public asset when post is APPROVED.
        Removes the old authenticated asset after successful promotion.
        """
        if img_meta.get("delivery_type") == "upload":
            return img_meta

        cls._configure()
        old_public_id = img_meta["public_id"]
        old_version = img_meta.get("version")
        signed_source_url = cls.generate_signed_url(old_public_id, version=old_version)

        public_folder = f"{settings.CLOUDINARY_FOLDER.rstrip('/')}/public"
        new_name = f"pub_{secrets.token_hex(10)}"

        result = cloudinary.uploader.upload(
            signed_source_url,
            folder=public_folder,
            public_id=new_name,
            resource_type="image",
            type="upload",
            format="webp",
            transformation=[{"quality": "auto", "width": 1400, "crop": "limit"}],
        )

        # Clean up the old authenticated pending asset
        try:
            cloudinary.uploader.destroy(
                old_public_id,
                resource_type="image",
                type="authenticated",
                invalidate=True,
            )
        except Exception as exc:
            logger.warning(f"Could not destroy old authenticated asset '{old_public_id}': {exc}")

        return {
            "public_id": result["public_id"],
            "version": result.get("version"),
            "format": result.get("format", "webp"),
            "width": result.get("width", img_meta.get("width")),
            "height": result.get("height", img_meta.get("height")),
            "bytes": result.get("bytes", img_meta.get("bytes")),
            "delivery_type": "upload",
        }

    @classmethod
    def upload_private_chat_image(
        cls, sanitized_bytes: bytes, conversation_id: str, uploader_id: str
    ) -> Dict[str, Any]:
        """Upload sanitized WebP chat image as authenticated private Cloudinary asset."""
        cls._configure()
        folder = f"{settings.CLOUDINARY_FOLDER.rstrip('/')}/chat/{conversation_id[:16]}"
        unique_name = f"msg_{uploader_id[:8]}_{secrets.token_hex(8)}"
        result = cloudinary.uploader.upload(
            io.BytesIO(sanitized_bytes),
            folder=folder,
            public_id=unique_name,
            resource_type="image",
            type="authenticated",
            format="webp",
            overwrite=False,
        )
        return {
            "public_id": result["public_id"],
            "version": str(result.get("version") or ""),
            "format": result.get("format", "webp"),
            "width": result.get("width"),
            "height": result.get("height"),
            "bytes": result.get("bytes"),
            "delivery_type": "authenticated",
        }

    @classmethod
    def upload_reader_document(cls, sanitized_bytes: bytes, user_id: str) -> Dict[str, Any]:
        """Upload private reader verification document (authenticated delivery only)."""
        cls._configure()
        folder = f"{settings.CLOUDINARY_FOLDER.rstrip('/')}/reader_docs/{user_id[:16]}"
        unique_name = f"doc_{secrets.token_hex(10)}"
        result = cloudinary.uploader.upload(
            io.BytesIO(sanitized_bytes),
            folder=folder,
            public_id=unique_name,
            resource_type="image",
            type="authenticated",
            format="webp",
            overwrite=False,
        )
        return {
            "public_id": result["public_id"],
            "version": str(result.get("version") or ""),
            "format": result.get("format", "webp"),
            "width": result.get("width"),
            "height": result.get("height"),
            "bytes": result.get("bytes"),
            "delivery_type": "authenticated",
        }

    @classmethod
    def upload_article_cover(cls, sanitized_bytes: bytes, author_id: str) -> Dict[str, Any]:
        """Upload editorial News/Article cover image as public optimized CDN asset."""
        cls._configure()
        folder = f"{settings.CLOUDINARY_FOLDER.rstrip('/')}/articles"
        unique_name = f"art_{author_id[:8]}_{secrets.token_hex(8)}"
        result = cloudinary.uploader.upload(
            io.BytesIO(sanitized_bytes),
            folder=folder,
            public_id=unique_name,
            resource_type="image",
            type="upload",
            format="webp",
            transformation=[{"quality": "auto", "width": 1600, "crop": "limit"}],
            overwrite=False,
        )
        return {
            "public_id": result["public_id"],
            "version": str(result.get("version") or ""),
            "url": result.get("secure_url") or cls.generate_public_url(result["public_id"], result.get("version")),
            "width": result.get("width"),
            "height": result.get("height"),
            "bytes": result.get("bytes"),
        }

    @classmethod
    def generate_signed_thumbnail_url(
        cls, public_id: str, version: Optional[Any] = None, width: int = 480
    ) -> str:
        """Generate a signed Cloudinary thumbnail URL for private chat images (NEVER log URL)."""
        cls._configure()
        url, _ = cloudinary.utils.cloudinary_url(
            public_id,
            resource_type="image",
            type="authenticated",
            sign_url=True,
            secure=True,
            version=version or None,
            transformation=[{"quality": "auto", "fetch_format": "auto", "width": width, "crop": "limit"}],
        )
        return url

    @classmethod
    def delete_image(cls, public_id: str, delivery_type: str = "authenticated") -> bool:
        """Delete an image from Cloudinary (used on orphan cancel or post deletion)."""
        if not cls.is_configured():
            return False
        try:
            cls._configure()
            cloudinary.uploader.destroy(
                public_id,
                resource_type="image",
                type=delivery_type,
                invalidate=True,
            )
            return True
        except Exception as exc:
            logger.warning(f"Failed to delete Cloudinary image '{public_id}' ({delivery_type}): {exc}")
            return False
