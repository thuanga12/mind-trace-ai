# NEWS_MANAGEMENT_REPORT.md — News & Editorial CMS

- **Separation from Community**: News uses dedicated tables (`article_categories`, `articles`, `article_bookmarks`) and routes (`/news`, `/news/[slug]`, `/admin/articles*`); `community_posts` is untouched.
- **Visibility & Scheduling**:
  - Public `GET /api/v1/news` and `GET /api/v1/news/{slug}` strictly filter `deleted_at IS NULL` AND (`status = 'PUBLISHED'` OR (`status = 'SCHEDULED'` AND `published_at <= now_utc`)).
  - `DRAFT` and future `SCHEDULED` articles return `404` on public endpoints without requiring a background worker.
- **XSS Protection**: `sanitize_article_html()` uses an allowlist HTML parser stripping `<script>`, `<iframe>`, `<style>`, `on*` event attributes, and `javascript:` URLs server-side on every create/update.
- **SEO & Media**: Unique Vietnamese-normalized slug generation (`slugify_vi`), `seo_title`, `meta_description`, `canonical_url`, and Cloudinary cover upload (`POST /api/v1/admin/articles/upload-cover`, ≤ 5 MB, EXIF stripped).
- **Audit**: Every Admin create, update, and soft-delete writes to `audit_logs`.
