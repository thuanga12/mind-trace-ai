import json
from app.core.database import SessionLocal, engine, Base
from app.core.security import get_password_hash
from app.models.models import (
    User,
    UserProfile,
    UserRoleEnum,
    Questionnaire,
    QuestionnaireQuestion,
    Professional,
    JournalEntry,
    CommunityPost,
    CommunityComment,
)

# Ensure tables exist
Base.metadata.create_all(bind=engine)


def seed_database():
    db = SessionLocal()
    try:
        # 1. Seed Demo User
        demo_user = db.query(User).filter(User.email == "demo@mindtrace.ai").first()
        if not demo_user:
            demo_user = User(
                email="demo@mindtrace.ai",
                hashed_password=get_password_hash("MindTrace@2026"),
                role=UserRoleEnum.USER.value,
                is_active=True,
                is_verified=True,
            )
            db.add(demo_user)
            db.flush()

            demo_profile = UserProfile(
                user_id=demo_user.id,
                full_name="Nguyễn Minh Khang",
                avatar_url="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
                bio="Người tìm kiếm sự cân bằng và thấu hiểu nội tâm.",
            )
            db.add(demo_profile)

        # 2. Seed Admin User
        admin_user = db.query(User).filter(User.email == "admin@mindtrace.ai").first()
        if not admin_user:
            admin_user = User(
                email="admin@mindtrace.ai",
                hashed_password=get_password_hash("Admin@MindTrace2026"),
                role=UserRoleEnum.ADMIN.value,
                is_active=True,
                is_verified=True,
            )
            db.add(admin_user)
            db.flush()

            admin_profile = UserProfile(
                user_id=admin_user.id,
                full_name="Quản Trị Viên Hệ Thống",
            )
            db.add(admin_profile)

        # 3. Seed Questionnaires (PHQ-9 & GAD-7)
        phq9 = db.query(Questionnaire).filter(Questionnaire.code == "PHQ-9").first()
        if not phq9:
            phq9 = Questionnaire(
                code="PHQ-9",
                title="Đánh giá Sàng lọc Trầm cảm PHQ-9 (Patient Health Questionnaire)",
                description="Thang đo chuẩn hóa 9 câu hỏi nhận diện triệu chứng trầm cảm trong 2 tuần qua.",
                disclaimer="Kết quả này chỉ mang tính chất sàng lọc sơ bộ hỗ trợ theo dõi cảm xúc, KHÔNG PHẢI là chẩn đoán y khoa chính thức.",
                estimated_minutes=3,
                is_active=True,
            )
            db.add(phq9)
            db.flush()

            phq9_questions = [
                ("Ít có hứng thú hoặc không tìm thấy niềm vui trong công việc hay hoạt động hàng ngày?", "Cảm giác chán nản kéo dài"),
                ("Cảm thấy buồn bã, chán nản, ủ rũ hoặc tuyệt vọng?", "Tâm trạng tiêu cực"),
                ("Khó đi vào giấc ngủ, giấc ngủ chập chờn hoặc ngủ quá nhiều?", "Rối loạn giấc ngủ"),
                ("Cảm thấy mệt mỏi, kiệt sức hoặc thiếu hụt năng lượng?", "Hụt năng lượng"),
                ("Ăn không ngon miệng hoặc ăn quá nhiều?", "Thay đổi thói quen ăn uống"),
                ("Cảm thấy tồi tệ về bản thân – thấy mình thất bại hoặc làm gia đình thất vọng?", "Tự trách bản thân quá mức"),
                ("Khó tập trung vào những việc như đọc báo, làm việc hoặc xem TV?", "Khó tập trung"),
                ("Di chuyển hoặc nói năng chậm chạp; hoặc ngược lại bồn chồn đứng ngồi không yên?", "Biểu hiện vận động tâm thần"),
                ("Có suy nghĩ rằng mình thà chết đi hoặc tự làm tổn thương bản thân?", "Tín hiệu khủng hoảng"),
            ]
            for order, (q_text, sub) in enumerate(phq9_questions, 1):
                db.add(QuestionnaireQuestion(questionnaire_id=phq9.id, order=order, text=q_text, subtext=sub))

        gad7 = db.query(Questionnaire).filter(Questionnaire.code == "GAD-7").first()
        if not gad7:
            gad7 = Questionnaire(
                code="GAD-7",
                title="Đánh giá Sàng lọc Lo âu GAD-7 (Generalized Anxiety Disorder)",
                description="Thang đo 7 câu hỏi sàng lọc mức độ lo âu lan tỏa trong 2 tuần gần nhất.",
                disclaimer="Thang đo phục vụ mục đích tự theo dõi, không thay thế việc khám trực tiếp cùng bác sĩ.",
                estimated_minutes=2,
                is_active=True,
            )
            db.add(gad7)
            db.flush()

            gad7_questions = [
                "Cảm thấy bồn chồn, căng thẳng, lo lắng hay đang đứng ngồi không yên?",
                "Không thể ngừng hoặc kiểm soát cảm giác lo âu?",
                "Lo lắng quá nhiều về các sự việc khác nhau?",
                "Gặp khó khăn trong việc thư giãn, thả lỏng cơ thể?",
                "Bồn chồn đến mức khó ngồi yên một chỗ?",
                "Dễ bị bực bội, khó chịu hoặc cáu gắt?",
                "Cảm thấy sợ hãi như thể có điều tồi tệ sắp xảy ra?",
            ]
            for order, q_text in enumerate(gad7_questions, 1):
                db.add(QuestionnaireQuestion(questionnaire_id=gad7.id, order=order, text=q_text))

        # 4. Seed Demo Professional
        pro_user = db.query(User).filter(User.email == "pro.leha@mindtrace.ai").first()
        if not pro_user:
            pro_user = User(
                email="pro.leha@mindtrace.ai",
                hashed_password=get_password_hash("ProLeHa@2026"),
                role=UserRoleEnum.PROFESSIONAL.value,
                is_active=True,
                is_verified=True,
            )
            db.add(pro_user)
            db.flush()

            db.add(
                UserProfile(
                    user_id=pro_user.id,
                    full_name="ThS. Tâm lý học Lê Thanh Hà",
                    avatar_url="https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=200&auto=format&fit=crop&q=80",
                    bio="Thạc sĩ Tâm lý học Lâm sàng ĐHQG với 9 năm kinh nghiệm tham vấn trầm cảm và quản lý stress.",
                )
            )

            db.add(
                Professional(
                    user_id=pro_user.id,
                    title="Chuyên gia Tâm lý Lâm sàng & Trị liệu CBT",
                    bio="Thạc sĩ Tâm lý học Lâm sàng. Hơn 9 năm đồng hành cùng người trẻ và nhân viên văn phòng.",
                    hourly_rate="600.000 đ / phiên 50 phút",
                    specializations_json=json.dumps(["Rối loạn lo âu", "Trầm cảm nhẹ & vừa", "Quản lý stress"]),
                    experience_years=9,
                    rating=4.9,
                    reviews_count=128,
                    is_verified=True,
                    is_demonstration_data=True,
                    available_slots_json=json.dumps(["Thứ 2: 18:00 - 21:00", "Thứ 4: 14:00 - 17:00", "Thứ 7: 09:00 - 16:00"]),
                )
            )

        # 5. Seed Sample Journal Entry
        journal = db.query(JournalEntry).filter(JournalEntry.title == "Buổi sáng nhẹ nhõm sau tuần làm việc bận rộn").first()
        if not journal and demo_user:
            db.add(
                JournalEntry(
                    user_id=demo_user.id,
                    title="Buổi sáng nhẹ nhõm sau tuần làm việc bận rộn",
                    content="Hôm nay mình dành trọn buổi sáng cuối tuần để uống cà phê và đọc sách. Nhìn lại tuần qua, dù deadline dự án rất gấp nhưng mình đã học được cách từ chối những cuộc họp không cần thiết. Cảm giác bình yên trở lại.",
                    mood_score=4,
                    mood_tag="Tốt",
                    tags_json=json.dumps(["Thư giãn", "Cuối tuần", "Cân bằng"]),
                    is_private=True,
                )
            )

        # 6. Seed Sample Community Post
        post = db.query(CommunityPost).filter(CommunityPost.title == "Làm thế nào để vượt qua cảm giác Imposter Syndrome?").first()
        if not post and demo_user:
            post = CommunityPost(
                author_id=demo_user.id,
                title="Làm thế nào để vượt qua cảm giác Imposter Syndrome?",
                content="Chào mọi người, mình mới được thăng chức nhóm trưởng nhưng ngày nào cũng lo sợ mình không đủ năng lực. Có bạn nào từng trải qua cảm giác này và đã vượt qua chưa?",
                tags_json=json.dumps(["Chia sẻ", "Công việc", "Lo âu"]),
                is_anonymous=True,
                likes_count=24,
                comments_count=1,
            )
            db.add(post)
            db.flush()

            db.add(
                CommunityComment(
                    post_id=post.id,
                    author_id=demo_user.id,
                    content="Cảm giác này rất phổ biến bạn ơi! Hãy ghi lại những thành quả nhỏ mỗi tuần để tự nhắc nhở bản thân.",
                    is_anonymous=True,
                    likes_count=8,
                )
            )

        db.commit()
        print("Successfully seeded MIND TRACE AI database with demo data!")
    except Exception as e:
        db.rollback()
        print(f"Error seeding database: {e}")
    finally:
        db.close()


if __name__ == "__main__":
    seed_database()

