import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";
import { AppShell } from "@/components/layout/AppShell";

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-be-vietnam-pro",
  display: "swap",
});

export const metadata: Metadata = {
  title: "MIND TRACE AI - Nền tảng Chăm sóc Sức khỏe Tâm trí Thông minh",
  description:
    "Hệ sinh thái theo dõi cảm xúc, đánh giá DASS-21, kết nối chuyên gia và tự khám phá chiêm nghiệm với trí tuệ nhân tạo.",
  icons: {
    icon: [
      { url: "/branding/logotachnen.png", type: "image/png" },
    ],
    shortcut: "/branding/logotachnen.png",
    apple: "/branding/logotachnen.png",
  },
};

const THEME_INIT_SCRIPT = `
(function() {
  try {
    var pref = localStorage.getItem('mt_theme_mode') || localStorage.getItem('mt_user_theme') || 'light';
    var resolved = pref === 'system'
      ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
      : (pref === 'dark' ? 'dark' : 'light');
    document.documentElement.dataset.theme = resolved;
    if (resolved === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  } catch (e) {
    document.documentElement.dataset.theme = 'light';
  }
})();
`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi" data-theme="light" suppressHydrationWarning className={beVietnamPro.variable}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body
        className={`${beVietnamPro.className} bg-[var(--bg)] text-[var(--text-primary)] antialiased selection:bg-[var(--primary)] selection:text-white`}
      >
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
