import type { Metadata, Viewport } from "next";
import "wanted-sans/fonts/webfonts/variable/split/WantedSansVariable.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "DDAREUNGI · 서울 자전거 이동 정보",
  description: "따릉이 대여소, 자전거 경로, 과거 사고다발지역, 날씨를 한 화면에서 비교합니다.",
};

export const viewport: Viewport = { themeColor: "#e4eae1", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
