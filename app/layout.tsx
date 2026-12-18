import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  metadataBase: new URL(
    "https://" +
      (process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL || "localhost:3000"),
  ),
  openGraph: {
    type: "website",
    locale: "vi_VN",
    siteName: "Our Love Story",
    title: "Our Love Story",
    description: "Chuyện của riêng hai đứa",
    images: [{ url: "/sunset.webp", width: 2061, height: 763, alt: "Hoàng hôn bên hồ" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Our Love Story",
    description: "Chuyện của riêng hai đứa",
    images: ["/sunset.webp"],
  },
  title: "Our Love Story · Chuyện chúng mình",
  description: "Đếm ngày yêu, cất ảnh, viết thư và lưu lại những nơi mình đã đi cùng nhau.",
  icons: { icon: "/favicon.svg" },
  robots: { index: false, follow: false },
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
