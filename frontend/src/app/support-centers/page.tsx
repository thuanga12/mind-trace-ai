"use client";

import React, { useMemo, useState } from "react";
import {
  Building2,
  MapPin,
  ExternalLink,
  Search,
  ShieldCheck,
  Info,
  Clock,
  Globe,
} from "lucide-react";

interface VerifiedSupportFacility {
  id: string;
  name: string;
  region: "Miền Bắc" | "Miền Trung" | "Miền Nam";
  city: string;
  type: string;
  address: string;
  website: string;
  hours: string;
  services: string[];
  verifiedNote: string;
}

const VERIFIED_FACILITIES: VerifiedSupportFacility[] = [
  {
    id: "nimh-bachmai",
    name: "Viện Sức khỏe Tâm thần – Bệnh viện Bạch Mai",
    region: "Miền Bắc",
    city: "Hà Nội",
    type: "Bệnh viện công lập tuyến Trung ương",
    address: "78 Giải Phóng, Phường Phương Mai, Quận Đống Đa, Hà Nội",
    website: "https://nimh.gov.vn",
    hours: "Thứ 2 – Thứ 6 (07:30 – 16:30), có khám theo yêu cầu",
    services: [
      "Khám & điều trị trầm cảm, rối loạn lo âu, rối loạn giấc ngủ",
      "Đánh giá trắc nghiệm tâm lý lâm sàng",
      "Tâm lý trị liệu cá nhân và gia đình",
    ],
    verifiedNote: "Cơ sở y tế công lập trực thuộc Bệnh viện Bạch Mai (Bộ Y tế).",
  },
  {
    id: "bvtt-tw1",
    name: "Bệnh viện Tâm thần Trung ương 1",
    region: "Miền Bắc",
    city: "Hà Nội",
    type: "Bệnh viện chuyên khoa tuyến Trung ương",
    address: "Xã Hòa Bình, Huyện Thường Tín, Hà Nội",
    website: "https://bvtttw1.gov.vn",
    hours: "Thứ 2 – Thứ 6 (07:30 – 16:30), trực cấp cứu 24/7",
    services: [
      "Khám chuyên khoa Tâm thần & phục hồi chức năng tâm lý",
      "Điều trị nội trú và ngoại trú các rối loạn sức khỏe tâm thần",
      "Tư vấn tâm lý lâm sàng",
    ],
    verifiedNote: "Bệnh viện chuyên khoa đầu ngành trực thuộc Bộ Y tế.",
  },
  {
    id: "bvtt-hanoi",
    name: "Bệnh viện Tâm thần Hà Nội",
    region: "Miền Bắc",
    city: "Hà Nội",
    type: "Bệnh viện công lập hạng I",
    address: "Ngõ 467 Nguyễn Văn Linh, Phường Sài Đồng, Quận Long Biên, Hà Nội",
    website: "https://benhvientamthanhanoi.com",
    hours: "Thứ 2 – Thứ 6 (07:30 – 17:00), trực cấp cứu 24/7",
    services: [
      "Khám và điều trị rối loạn cảm xúc, stress, mất ngủ",
      "Tham vấn và trị liệu tâm lý",
      "Chăm sóc sức khỏe tâm thần cộng đồng",
    ],
    verifiedNote: "Cơ sở y tế công lập trực thuộc Sở Y tế Hà Nội.",
  },
  {
    id: "bvtt-danang",
    name: "Bệnh viện Tâm thần Đà Nẵng",
    region: "Miền Trung",
    city: "Đà Nẵng",
    type: "Bệnh viện công lập chuyên khoa",
    address: "193 Nguyễn Lương Bằng, Phường Hòa Khánh Bắc, Quận Liên Chiểu, Đà Nẵng",
    website: "https://benhvientamthandanang.org.vn",
    hours: "Thứ 2 – Thứ 6 (07:30 – 17:00), trực cấp cứu 24/7",
    services: [
      "Khám chuyên khoa Tâm thần người lớn & trẻ em",
      "Đánh giá tâm lý & can thiệp rối loạn lo âu, trầm cảm",
      "Phục hồi chức năng tâm lý xã hội",
    ],
    verifiedNote: "Cơ sở y tế công lập trực thuộc Sở Y tế TP. Đà Nẵng.",
  },
  {
    id: "bvtt-hcm",
    name: "Bệnh viện Tâm thần TP. Hồ Chí Minh",
    region: "Miền Nam",
    city: "TP. Hồ Chí Minh",
    type: "Bệnh viện công lập chuyên khoa hạng I",
    address: "766 Võ Văn Kiệt, Phường 1, Quận 5, TP. Hồ Chí Minh",
    website: "https://bvtt-tphcm.org.vn",
    hours: "Thứ 2 – Thứ 6 (07:00 – 16:30), có khám ngoài giờ",
    services: [
      "Khám & điều trị các rối loạn lo âu, trầm cảm, rối loạn giấc ngủ",
      "Khoa Tâm lý lâm sàng & Tâm lý trị liệu",
      "Khám chuyên khoa tâm thần trẻ em & vị thành niên",
    ],
    verifiedNote: "Cơ sở y tế công lập trực thuộc Sở Y tế TP.HCM.",
  },
  {
    id: "umc-hcm",
    name: "Phòng khám Tâm thần kinh – Bệnh viện Đại học Y Dược TP.HCM",
    region: "Miền Nam",
    city: "TP. Hồ Chí Minh",
    type: "Bệnh viện đại học công lập",
    address: "215 Hồng Bàng, Phường 11, Quận 5, TP. Hồ Chí Minh",
    website: "https://bvdaihoc.com.vn",
    hours: "Thứ 2 – Thứ 6 (06:30 – 16:30), Thứ 7 (06:30 – 12:00)",
    services: [
      "Khám chuyên khoa Tâm thần kinh & Rối loạn giấc ngủ",
      "Đánh giá và điều trị căng thẳng, trầm cảm, lo âu",
      "Phối hợp bác sĩ chuyên khoa & chuyên viên tâm lý lâm sàng",
    ],
    verifiedNote: "Bệnh viện công lập trực thuộc Đại học Y Dược TP.HCM.",
  },
  {
    id: "bvtt-tw2",
    name: "Bệnh viện Tâm thần Trung ương 2",
    region: "Miền Nam",
    city: "Đồng Nai",
    type: "Bệnh viện chuyên khoa tuyến Trung ương",
    address: "253 Nguyễn Ái Quốc, Phường Tân Phong, TP. Biên Hòa, Đồng Nai",
    website: "https://bvtttw2.gov.vn",
    hours: "Thứ 2 – Thứ 6 (07:30 – 16:30), trực cấp cứu 24/7",
    services: [
      "Khám chuyên khoa sức khỏe tâm thần toàn diện",
      "Điều trị nội trú, ngoại trú & phục hồi chức năng",
      "Tư vấn tâm lý lâm sàng",
    ],
    verifiedNote: "Bệnh viện chuyên khoa tuyến Trung ương trực thuộc Bộ Y tế.",
  },
];

export default function SupportCentersPage() {
  const [region, setRegion] = useState<"Tất cả" | "Miền Bắc" | "Miền Trung" | "Miền Nam">("Tất cả");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return VERIFIED_FACILITIES.filter((f) => {
      if (region !== "Tất cả" && f.region !== region) return false;
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.city.toLowerCase().includes(q) ||
        f.address.toLowerCase().includes(q) ||
        f.services.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [region, query]);

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {/* Header */}
      <div className="pb-4 border-b border-[var(--border)]">
        <div className="flex items-center gap-2 text-[#326F65] dark:text-[#75B8AC] text-xs font-semibold mb-1">
          <ShieldCheck className="w-4 h-4" />
          <span>DANH BẠ CƠ SỞ Y TẾ & HỖ TRỢ TÂM LÝ CHÍNH THỐNG</span>
        </div>
        <h1 className="text-2xl font-extrabold text-[var(--text-primary)]">
          Tìm cơ sở hỗ trợ tâm lý
        </h1>
        <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-3xl leading-relaxed">
          Danh sách các bệnh viện công lập, viện sức khỏe tâm thần và phòng khám chuyên khoa có thật tại Việt Nam với thông tin được xác minh công khai. Trang này hoàn toàn tách biệt với các dịch vụ giải trí Tarot và Thần số học.
        </p>
      </div>

      {/* Info Notice */}
      <div className="p-4 rounded-2xl bg-[#548E84]/10 border border-[#548E84]/30 flex items-start gap-3">
        <Info className="w-5 h-5 text-[#326F65] dark:text-[#75B8AC] shrink-0 mt-0.5" />
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          <strong className="text-[var(--text-primary)]">Lưu ý quan trọng:</strong> Mind Trace AI không thu phí trung gian và không thay thế khám chữa bệnh. Nếu bạn có điểm sàng lọc DASS-21 ở mức cao hoặc cần đánh giá lâm sàng chính thức, vui lòng liên hệ trực tiếp các cơ sở y tế chuyên khoa dưới đây qua trang web chính thức để đặt lịch khám.
        </p>
      </div>

      {/* Search & Region Filter */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="flex flex-wrap gap-2">
          {(["Tất cả", "Miền Bắc", "Miền Trung", "Miền Nam"] as const).map((r) => (
            <button
              key={r}
              onClick={() => setRegion(r)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                region === r
                  ? "bg-[#326F65] text-white border-[#326F65]"
                  : "bg-[var(--surface)] text-[var(--text-secondary)] border-[var(--border)] hover:border-[#548E84]"
              }`}
            >
              {r}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm theo tên bệnh viện, tỉnh/thành..."
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] pl-9 pr-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#548E84]"
          />
        </div>
      </div>

      {/* Facilities Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {filtered.map((f) => (
          <div key={f.id} className="astra-card p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <div className="p-2 rounded-xl bg-[#548E84]/15 text-[#326F65] dark:text-[#75B8AC] shrink-0">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-[var(--text-primary)] leading-snug">{f.name}</h2>
                    <p className="text-[11px] text-[#548E84] font-medium mt-0.5">{f.type}</p>
                  </div>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--text-secondary)] shrink-0">
                  {f.city}
                </span>
              </div>

              <div className="space-y-1.5 text-xs text-[var(--text-secondary)]">
                <p className="flex items-start gap-2">
                  <MapPin className="w-3.5 h-3.5 text-[#548E84] shrink-0 mt-0.5" />
                  <span>{f.address}</span>
                </p>
                <p className="flex items-start gap-2">
                  <Clock className="w-3.5 h-3.5 text-[#548E84] shrink-0 mt-0.5" />
                  <span>{f.hours}</span>
                </p>
              </div>

              <div className="space-y-1">
                <p className="text-[11px] font-semibold text-[var(--text-primary)]">Dịch vụ chuyên khoa:</p>
                <ul className="space-y-1 text-[11px] text-[var(--text-secondary)]">
                  {f.services.map((s, idx) => (
                    <li key={idx}>• {s}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between gap-3">
              <span className="text-[10px] text-[var(--text-secondary)] flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                {f.verifiedNote}
              </span>
              <a
                href={f.website}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#326F65] hover:bg-[#28594F] text-white text-[11px] font-semibold shrink-0 transition-colors"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>Website chính thức</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
