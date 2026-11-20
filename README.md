# 🌌 MIND TRACE AI — Nền Tảng Chăm Sóc Sức Khỏe Tâm Trí Thông Minh

**Mind Trace AI** là nền tảng chăm sóc sức khỏe tinh thần ưu tiên tiếng Việt (*Vietnamese-first AI-powered mental wellness platform*), kết hợp trắc nghiệm sàng lọc tâm lý chuẩn hóa, phân tích phổ cảm xúc bằng trí tuệ nhân tạo, nhật ký riêng tư, mạng lưới tham vấn chuyên gia và các trải nghiệm tự chiêm nghiệm nội tâm (Tarot & Thần số học).

Giao diện ứng dụng được thiết kế lấy cảm hứng từ ngôn ngữ thị giác sang trọng, tương lai của bảng điều khiển **ASTRA Dashboard** (dark mode cao cấp, ánh hào quang tím-vàng-cyan, thẻ bo góc mờ kính và biểu đồ cảm xúc trực quan).

---

## 🎨 HỆ THỐNG THIẾT KẾ (DESIGN SYSTEM)

| Phần tử / Màu sắc | Mã màu HEX | Ý nghĩa biểu đạt |
|---|---|---|
| **Background chính** | `#0B0916` | Không gian đêm tĩnh lặng, giảm mỏi mắt |
| **Sidebar cố định** | `#090813` | Độ tương phản phân tách phân khu chức năng |
| **Cards / Panels** | `#171329` | Thẻ bề mặt nổi bật với viền phát sáng mờ |
| **Secondary Surface** | `#211B38` | Vùng tương tác nổi bật & input |
| **Primary Purple** | `#6457E8` | Đại diện cho trí tuệ nhân tạo & tâm thức |
| **Accent Gold** | `#FFCB24` | Ánh sáng của hy vọng, sự thấu cảm & thức tỉnh |
| **Accent Cyan** | `#49C8DC` | Sự bình yên, hồi phục và tươi mới |
| **Border Dark** | `#302848` | Đường viền tinh tế, tương phản đạt chuẩn WCAG AA |
| **Text Primary** | `#F7F5FF` | Chữ chính dễ đọc, hỗ trợ 100% tiếng Việt Unicode |
| **Text Secondary** | `#A6A0BF` | Phụ đề & chú thích dịu mắt |

---

## 🛡️ NGUYÊN TẮC AN TOÀN Y TẾ & BẢO MẬT DỮ LIỆU

1. **Giới hạn Sàng lọc (Non-diagnostic):** Các thang đo **PHQ-9** (Trầm cảm) và **GAD-7** (Lo âu) phục vụ tự theo dõi cảm xúc, **tuyệt đối không thay thế chẩn đoán y khoa chính thức** của bác sĩ tâm thần.
2. **Quy tắc Chấm điểm Cố định:** Điểm số sàng lọc được tính toán 100% theo giải thuật chuẩn tắc (Rule-based Clinical Scoring). **AI tuyệt đối không được tự ý can thiệp hoặc thay đổi điểm số chuẩn hóa**.
3. **Quy trình Xử lý Khủng hoảng (Crisis Escalation):** Khi phát hiện tín hiệu tự hại (Câu 9 PHQ-9 > 0 hoặc từ khóa khủng hoảng trong đoạn chat), hệ thống lập tức kích hoạt thông báo đỏ và hiển thị đường dây nóng khẩn cấp:
   - 📞 **Tổng đài Hỗ trợ Tâm lý Quốc gia:** `1900 599 930` (24/7)
   - 🚑 **Cấp cứu Y tế:** `115`
4. **Quyền riêng tư Tuyệt đối:** Nhật ký cảm xúc và kết quả trắc nghiệm luôn ở trạng thái **Private mặc định**, tuân thủ **Nghị định 13/2023/NĐ-CP** về bảo vệ dữ liệu cá nhân tại Việt Nam. Không bao giờ tự động chia sẻ lên cộng đồng.

---

## 📂 KIẾN TRÚC DỰ ÁN (MONOREPO STRUCTURE)

```
mind-trace-ai/
├── frontend/                     # Next.js 14 App Router, TypeScript, Tailwind CSS
│   ├── src/
│   │   ├── app/
│   │   │   ├── (auth)/login/     # Đăng nhập & chế độ Demo Account
│   │   │   ├── (auth)/register/  # Đăng ký với điều khoản bảo mật
│   │   │   ├── screening/        # Sàng lọc PHQ-9 & GAD-7 từng câu hỏi một
│   │   │   ├── ai-analysis/      # Phân tích phổ cảm xúc văn bản với AI
│   │   │   ├── journal/          # Nhật ký cảm xúc bảo mật riêng tư
│   │   │   ├── history/          # Lịch sử phân tích & trắc nghiệm
│   │   │   ├── community/        # Cộng đồng chia sẻ tích cực & ẩn danh
│   │   │   ├── experts/          # Danh bạ chuyên gia & đặt lịch tham vấn
│   │   │   ├── appointments/     # Quản lý lịch hẹn tư vấn
│   │   │   ├── tarot/            # Rút bài Tarot chiêm nghiệm nội tâm
│   │   │   ├── numerology/       # Thần số học & Con số đường đời
│   │   │   ├── companion/        # Trợ lý AI đàm thoại & bộ lọc an toàn
│   │   │   ├── profile/          # Hồ sơ cá nhân
│   │   │   ├── settings/         # Cài đặt quyền riêng tư & xuất dữ liệu
│   │   │   ├── globals.css       # Hiệu ứng hào quang, gradients, thẻ ASTRA
│   │   │   ├── layout.tsx        # Layout chuẩn với AppShell
│   │   │   └── page.tsx          # Dashboard Tổng quan ASTRA
│   │   ├── components/
│   │   │   ├── layout/           # Sidebar, Navbar, MobileNav, AppShell
│   │   │   └── dashboard/        # WelcomeBanner, CheckinCard, AIAnalysisCard, Charts
│   │   ├── features/auth/        # AuthProvider & Context
│   │   ├── lib/                  # utils, mockData, constants
│   │   └── types/                # TypeScript types & interfaces
│   └── package.json
├── backend/                      # Python FastAPI, SQLAlchemy 2.0, Pydantic
│   ├── app/
│   │   ├── api/v1/               # Auth, Screening, AI, Journals, Dashboard, Community, Experts, Tarot, Numerology
│   │   ├── core/                 # Config (Pydantic Settings), Security (Bcrypt/JWT), Database, Deps
│   │   ├── models/               # 21 SQLAlchemy Models cho toàn bộ hệ thống
│   │   ├── schemas/              # Pydantic validation schemas
│   │   ├── services/             # ScreeningService, CrisisService, AIService (Pluggable LLM/Mock)
│   │   ├── main.py               # FastAPI application & CORS
│   │   └── seed.py               # Script nạp dữ liệu mẫu khởi tạo
│   ├── tests/                    # Bộ kiểm thử đơn vị & tích hợp (pytest)
│   ├── Dockerfile
│   └── requirements.txt
├── docker-compose.yml            # Khởi chạy PostgreSQL 16 & Backend
├── .env.example
└── README.md
```

---

## 🚀 HƯỚNG DẪN KHỞI CHẠY (LOCAL STARTUP INSTRUCTIONS)

### 1. Khởi chạy Backend (FastAPI)

Mở PowerShell tại thư mục `backend`:

```powershell
cd C:\Users\ADMIN\.gemini\antigravity\scratch\mind-trace-ai\backend

# Kích hoạt môi trường ảo Python đã thiết lập
.\.venv\Scripts\Activate.ps1

# Chạy seed dữ liệu mẫu (nếu chưa chạy)
python -m app.seed

# Khởi chạy server FastAPI (cổng 8000)
uvicorn app.main:app --reload --port 8000
```

- API Docs (Swagger UI): `http://127.0.0.1:8000/docs`
- Health check: `http://127.0.0.1:8000/health`

### 2. Chạy Kiểm Thử Backend (Unit & Integration Tests)

```powershell
cd C:\Users\ADMIN\.gemini\antigravity\scratch\mind-trace-ai\backend
$env:PYTHONPATH="C:\Users\ADMIN\.gemini\antigravity\scratch\mind-trace-ai\backend"
.\.venv\Scripts\python.exe -m pytest -p no:asyncio -v
```
*(Kết quả: 11/11 bài kiểm thử vượt qua với độ bao phủ từ PHQ-9, GAD-7, AI Crisis detection đến JWT Auth).*

### 3. Khởi chạy Frontend (Next.js)

Mở một cửa sổ dòng lệnh khác tại thư mục `frontend`:

```powershell
cd C:\Users\ADMIN\.gemini\antigravity\scratch\mind-trace-ai\frontend

# Khởi chạy Next.js Development Server (cổng 3000)
pnpm run dev
```

Truy cập ứng dụng tại: `http://localhost:3000`

---

## 🔑 TÀI KHOẢN TRẢI NGHIỆM SẴN CÓ (DEMO ACCOUNTS)

Ứng dụng hỗ trợ nút **"Đăng nhập ngay" (Demo 1-Click)** trên giao diện `/login`:

| Loại tài khoản | Email | Mật khẩu mặc định | Quyền hạn |
|---|---|---|---|
| **Người dùng (USER)** | `demo@mindtrace.ai` | `MindTrace@2026` | Trọn bộ tính năng cá nhân, nhật ký, trắc nghiệm |
| **Quản trị viên (ADMIN)** | `admin@mindtrace.ai` | `Admin@MindTrace2026` | Quản trị hệ thống & duyệt chuyên gia |
| **Chuyên gia (PRO)** | `pro.leha@mindtrace.ai` | `ProLeHa@2026` | Hồ sơ chuyên gia tâm lý lâm sàng |

---

## 📊 TRẠNG THÁI TÍNH NĂNG (FEATURE STATUS)

- [x] **Thiết kế giao diện ASTRA:** Bảng màu tối chuẩn mực, thẻ viền phát sáng, gradients tím/vàng/cyan, hỗ trợ responsive mobile drawer.
- [x] **Xác thực người dùng:** Đăng nhập, Đăng ký, RBAC (USER, PROFESSIONAL, MODERATOR, ADMIN), Demo mode.
- [x] **Kiểm tra tâm lý chuẩn hóa:** Trắc nghiệm PHQ-9 & GAD-7 hiển thị từng câu hỏi, thanh tiến độ, thuật toán chấm điểm cố định, cảnh báo khủng hoảng câu 9.
- [x] **Phân tích cảm xúc AI:** Phân tích văn bản tiếng Việt tự do, trích xuất phổ cảm xúc (confidence bar), chủ đề, tín hiệu stress, phản hồi thấu cảm.
- [x] **Nhật ký cảm xúc:** Trình soạn thảo nhật ký, phân loại cảm xúc 5 mức, tìm kiếm, lưu trữ riêng tư mặc định.
- [x] **Biểu đồ xu hướng:** Recharts Area Chart (Tâm trạng vs Căng thẳng) & Donut Chart (Phân bổ cảm xúc).
- [x] **Cộng đồng chia sẻ:** Bảng tin thảo luận, chế độ đăng bài ẩn danh bảo vệ danh tính, thả tim, bình luận, tính năng báo cáo vi phạm.
- [x] **Tham vấn chuyên gia:** Danh bạ chuyên gia thẩm định, hồ sơ năng lực, đặt lịch hẹn trực tuyến (gắn nhãn dữ liệu thử nghiệm minh bạch).
- [x] **Tự khám phá (Tarot & Thần số học):** Rút bài 1 lá/3 lá với thông điệp phản chiếu nội tâm; tính toán con số đường đời từ ngày sinh (định vị chiêm nghiệm & giải trí rõ ràng).
- [x] **Trợ lý AI Đồng hành:** Đàm thoại tiếng Việt thấu cảm, phát hiện từ khóa khủng hoảng và cung cấp đường dây nóng khẩn cấp `1900 599 930`.
- [x] **Cài đặt & Quyền riêng tư:** Tùy chọn quản lý đồng thuận, xuất dữ liệu JSON cá nhân và yêu cầu xóa tài khoản theo Nghị định 13/2023/NĐ-CP.

