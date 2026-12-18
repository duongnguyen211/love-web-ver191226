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
    images: [
      { url: "/cover-1908.webp", width: 1748, height: 2048, alt: "Hai đứa bên hồ lúc hoàng hôn" },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Our Love Story",
    description: "Chuyện của riêng hai đứa",
    images: ["/cover-1908.webp"],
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
