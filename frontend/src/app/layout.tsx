import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/layout/AppShell";

export const metadata: Metadata = {
  title: "MIND TRACE AI - Nền tảng Chăm sóc Sức khỏe Tâm trí Thông minh",
  description: "Hệ sinh thái theo dõi cảm xúc, sàng lọc tâm lý PHQ-9/GAD-7, kết nối chuyên gia và tự khám phá chiêm nghiệm với trí tuệ nhân tạo.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-[#0B0916] text-[#F7F5FF] antialiased selection:bg-[#6457E8] selection:text-white">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}

