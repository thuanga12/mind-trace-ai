import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  Brain,
  Zap,
  Eye,
  Activity,
  Heart,
  ArrowLeft,
  Sparkles,
  BookOpen,
  Clock,
  ClipboardList,
} from "lucide-react";
import { LandingHeader } from "@/components/layout/LandingHeader";

interface KnowledgeTopic {
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  accent: string;
  keyPoints: { title: string; summary: string }[];
}

const KNOWLEDGE_TOPICS: Record<string, KnowledgeTopic> = {
  "hieu-ung-tam-ly": {
    slug: "hieu-ung-tam-ly",
    title: "Hiệu ứng tâm lý",
    subtitle: "Khám phá các quy luật và thiên kiến nhận thức ảnh hưởng đến quyết định hàng ngày",
    description:
      "Chuyên mục tổng hợp các hiệu ứng tâm lý kinh điển giúp bạn nhận diện cơ chế vận hành của tâm trí trong học tập, công việc và các mối quan hệ.",
    accent: "text-[#FFCB24]",
    keyPoints: [
      {
        title: "Hiệu ứng Spotlight (Ánh đèn sân khấu)",
        summary: "Xu hướng phóng đại mức độ người khác chú ý đến ngoại hình hoặc sai sót nhỏ của chúng ta.",
      },
      {
        title: "Hiệu ứng Zeigarnik",
        summary: "Não bộ ghi nhớ những công việc dang dở rõ hơn những việc đã hoàn thành, dễ gây căng thẳng âm ỉ.",
      },
      {
        title: "Thiên kiến xác nhận (Confirmation Bias)",
        summary: "Xu hướng tìm kiếm và tin tưởng những thông tin củng cố niềm tin sẵn có của bản thân.",
      },
    ],
  },
  "khoa-hoc-than-kinh": {
    slug: "khoa-hoc-than-kinh",
    title: "Khoa học thần kinh",
    subtitle: "Hiểu cách não bộ, chất dẫn truyền thần kinh và giấc ngủ tác động tới sức khỏe tinh thần",
    description:
      "Góc nhìn khoa học về hệ thần kinh, trục phản ứng stress và các thói quen giúp nuôi dưỡng khả năng phục hồi tự nhiên của não bộ.",
    accent: "text-[#49C8DC]",
    keyPoints: [
      {
        title: "Tính dẻo thần kinh (Neuroplasticity)",
        summary: "Não bộ có khả năng tái cấu trúc kết nối thần kinh suốt đời thông qua thói quen và thực hành chánh niệm.",
      },
      {
        title: "Hạch hạnh nhân & Phản ứng căng thẳng",
        summary: "Khi stress kéo dài, hệ thần kinh giao cảm dễ kích hoạt quá mức, ảnh hưởng tới giấc ngủ và khả năng tập trung.",
      },
      {
        title: "Nhịp sinh học và giấc ngủ sâu",
        summary: "Giấc ngủ chất lượng giúp não bộ củng cố trí nhớ và cân bằng cảm xúc cho ngày hôm sau.",
      },
    ],
  },
  "nhan-thuc": {
    slug: "nhan-thuc",
    title: "Nhận thức",
    subtitle: "Cách chúng ta tiếp nhận thông tin, suy nghĩ và xây dựng góc nhìn về cuộc sống",
    description:
      "Tìm hiểu về tâm lý học nhận thức, mô hình suy nghĩ tự động và phương pháp tái cấu trúc nhận thức lành mạnh.",
    accent: "text-[#A78BFA]",
    keyPoints: [
      {
        title: "Suy nghĩ tự động (Automatic Thoughts)",
        summary: "Những dòng suy nghĩ thoáng qua ngay lập tức khi gặp sự kiện, thường định hình cảm xúc tiếp theo.",
      },
      {
        title: "Quá tải chú ý (Cognitive Overload)",
        summary: "Tiếp nhận quá nhiều thông tin số liên tục làm giảm năng lực ra quyết định và tăng mệt mỏi tinh thần.",
      },
      {
        title: "Tư duy phản biện & tự quan sát",
        summary: "Tách biệt giữa 'sự việc thực tế' và 'cách mình diễn giải' giúp giảm lo âu không cần thiết.",
      },
    ],
  },
  "ngon-ngu-co-the": {
    slug: "ngon-ngu-co-the",
    title: "Ngôn ngữ cơ thể",
    subtitle: "Nhận diện tín hiệu phi ngôn ngữ để giao tiếp tinh tế và thấu hiểu bản thân hơn",
    description:
      "Từ ánh mắt, tư thế đến nhịp thở — cơ thể luôn gửi đi những thông điệp trung thực về trạng thái cảm xúc bên trong.",
    accent: "text-[#10B981]",
    keyPoints: [
      {
        title: "Tư thế mở & cảm giác an toàn",
        summary: "Thả lỏng vai và giữ tư thế cân bằng giúp hệ thần kinh nhận tín hiệu thư giãn.",
      },
      {
        title: "Vi biểu cảm khuôn mặt",
        summary: "Những thay đổi rất nhanh trên nét mặt phản ánh cảm xúc tức thời trước khi lời nói được cất lên.",
      },
      {
        title: "Lắng nghe chủ động bằng ánh mắt",
        summary: "Giao tiếp ánh mắt tự nhiên kết hợp gật đầu nhẹ tạo sự tin cậy trong đối thoại.",
      },
    ],
  },
  "hanh-vi-va-cam-xuc": {
    slug: "hanh-vi-va-cam-xuc",
    title: "Hành vi và cảm xúc",
    subtitle: "Kết nối giữa cảm xúc bên trong, hành vi lặp lại và nghệ thuật điều hòa tâm trạng",
    description:
      "Khám phá vòng lặp thói quen, cơ chế trì hoãn cảm xúc và những bước nhỏ thực tế để chăm sóc tinh thần mỗi ngày.",
    accent: "text-[#FF4D8D]",
    keyPoints: [
      {
        title: "Gọi tên cảm xúc (Affect Labeling)",
        summary: "Chỉ cần đặt đúng tên cho cảm xúc đang trải qua đã giúp giảm cường độ căng thẳng một cách rõ rệt.",
      },
      {
        title: "Trì hoãn không phải do lười biếng",
        summary: "Phần lớn sự trì hoãn bắt nguồn từ việc né tránh cảm xúc khó chịu như sợ thất bại hoặc quá tải.",
      },
      {
        title: "Thiết lập ranh giới lành mạnh",
        summary: "Biết nói 'không' đúng lúc giúp bảo vệ năng lượng cảm xúc và duy trì mối quan hệ bền vững.",
      },
    ],
  },
};

export function generateStaticParams() {
  return Object.keys(KNOWLEDGE_TOPICS).map((slug) => ({ slug }));
}

export default function KnowledgeTopicPage({ params }: { params: { slug: string } }) {
  const topic = KNOWLEDGE_TOPICS[params.slug];
  if (!topic) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-[#0B0B14] text-[#F7F5FF]">
      <LandingHeader />

      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-medium text-[#A6A0BF] hover:text-[#F7F5FF] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay về Trang chủ</span>
          </Link>

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFCB24]/15 border border-[#FFCB24]/30 text-[#FFCB24] text-[11px] font-semibold">
            <Clock className="w-3.5 h-3.5" />
            <span>Chuyên mục đang phát triển & cập nhật thêm bài viết chuyên sâu</span>
          </span>
        </div>

        <section className="astra-card p-6 sm:p-8 space-y-4">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#49C8DC]">
            <BookOpen className="w-4 h-4" />
            <span>Kiến thức tâm lý • Mind Trace AI</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-[#F7F5FF] font-['Plus_Jakarta_Sans']">
            {topic.title}
          </h1>
          <p className={`text-sm sm:text-base font-medium ${topic.accent}`}>{topic.subtitle}</p>
          <p className="text-xs sm:text-sm text-[#A6A0BF] leading-relaxed max-w-3xl">
            {topic.description}
          </p>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {topic.keyPoints.map((kp) => (
            <article
              key={kp.title}
              className="p-5 rounded-2xl bg-[#110E22] border border-[#302848] space-y-2.5"
            >
              <h2 className="text-sm font-bold text-[#F7F5FF]">{kp.title}</h2>
              <p className="text-xs text-[#A6A0BF] leading-relaxed">{kp.summary}</p>
            </article>
          ))}
        </section>

        <section className="p-6 rounded-2xl bg-gradient-to-r from-[#171329] via-[#1C1638] to-[#171329] border border-[#6457E8]/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-bold text-[#F7F5FF]">Muốn thực hành tự chiêm nghiệm ngay hôm nay?</h3>
            <p className="text-xs text-[#A6A0BF] mt-1">
              Thử rút 1 lá bài Tarot thông điệp miễn phí hoặc thực hiện sàng lọc tâm lý chuẩn hóa PHQ-9 / GAD-7.
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              href="/tarot/daily"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6457E8] hover:bg-[#786DF0] text-white text-xs font-semibold transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Tarot miễn phí</span>
            </Link>
            <Link
              href="/screening"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#171329] border border-[#302848] hover:border-[#49C8DC]/50 text-xs font-semibold text-[#F7F5FF]"
            >
              <ClipboardList className="w-3.5 h-3.5 text-[#49C8DC]" />
              <span>Kiểm tra tâm lý</span>
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
