"""Server-side HTML allowlist sanitizer for News/Editorial Articles.

Strips all <script>, <style>, <iframe>, <object>, <svg>, event handlers (on*),
and javascript:/data: URLs to prevent stored XSS without requiring native C libs.
"""

from html import escape
from html.parser import HTMLParser
import re
from typing import Dict, List, Set, Tuple
import unicodedata


ALLOWED_TAGS: Set[str] = {
    "p", "br", "h2", "h3", "h4", "strong", "b", "em", "i", "u",
    "ul", "ol", "li", "blockquote", "a", "img", "code", "pre", "hr", "span",
}
VOID_TAGS: Set[str] = {"br", "hr", "img"}
DROP_CONTENT_TAGS: Set[str] = {"script", "style", "iframe", "object", "embed", "svg", "noscript"}
ALLOWED_ATTRS: Dict[str, Set[str]] = {
    "a": {"href", "title", "target", "rel"},
    "img": {"src", "alt", "title"},
}


def _is_safe_url(url: str, allow_relative: bool = True) -> bool:
    cleaned = (url or "").strip()
    if not cleaned:
        return False
    lower = cleaned.lower()
    if lower.startswith(("http://", "https://")):
        return True
    if allow_relative and cleaned.startswith("/") and not cleaned.startswith("//"):
        return True
    return False


class _SafeHTMLSanitizer(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.parts: List[str] = []
        self.drop_depth: int = 0
        self.open_tags: List[str] = []

    def handle_starttag(self, tag: str, attrs: List[Tuple[str, str | None]]) -> None:
        t = tag.lower()
        if t in DROP_CONTENT_TAGS:
            self.drop_depth += 1
            return
        if self.drop_depth > 0 or t not in ALLOWED_TAGS:
            return

        allowed = ALLOWED_ATTRS.get(t, set())
        clean_attrs: List[str] = []
        has_rel = False
        for k, v in attrs:
            key = (k or "").lower().strip()
            if not key or key.startswith("on") or key not in allowed:
                continue
            val = (v or "").strip()
            if key in ("href", "src"):
                if not _is_safe_url(val, allow_relative=(key == "href")):
                    continue
            if key == "target":
                val = "_blank" if val == "_blank" else "_self"
            if key == "rel":
                has_rel = True
                val = "noopener noreferrer nofollow"
            clean_attrs.append(f'{key}="{escape(val, quote=True)}"')

        if t == "a" and not has_rel:
            clean_attrs.append('rel="noopener noreferrer nofollow"')

        attr_str = (" " + " ".join(clean_attrs)) if clean_attrs else ""
        if t in VOID_TAGS:
            self.parts.append(f"<{t}{attr_str} />")
        else:
            self.parts.append(f"<{t}{attr_str}>")
            self.open_tags.append(t)

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        if t in DROP_CONTENT_TAGS:
            if self.drop_depth > 0:
                self.drop_depth -= 1
            return
        if self.drop_depth > 0 or t not in ALLOWED_TAGS or t in VOID_TAGS:
            return
        if t in self.open_tags:
            while self.open_tags:
                top = self.open_tags.pop()
                self.parts.append(f"</{top}>")
                if top == t:
                    break

    def handle_data(self, data: str) -> None:
        if self.drop_depth > 0:
            return
        self.parts.append(escape(data))

    def get_html(self) -> str:
        while self.open_tags:
            self.parts.append(f"</{self.open_tags.pop()}>")
        return "".join(self.parts).strip()


def sanitize_article_html(raw_html: str) -> str:
    """Sanitize editorial HTML strictly using an allowlist parser."""
    if not raw_html:
        return ""
    parser = _SafeHTMLSanitizer()
    parser.feed(raw_html)
    parser.close()
    return parser.get_html()


def slugify_vi(text: str) -> str:
    """Convert Vietnamese text into a clean URL-safe ASCII slug."""
    val = (text or "").strip().lower()
    val = val.replace("đ", "d").replace("Đ", "d")
    val = unicodedata.normalize("NFD", val)
    val = "".join(ch for ch in val if unicodedata.category(ch) != "Mn")
    val = re.sub(r"[^a-z0-9]+", "-", val).strip("-")
    return val[:180] or "bai-viet"
