import type { Metadata } from "next";
import { HomeButton } from "@/components/HomeButton";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI클론 싱크로율 테스트",
  description: "24개의 선택과 카카오톡 말투 페르소나로 즐기는 오락형 AI클론 테스트",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <HomeButton />
        {children}
      </body>
    </html>
  );
}
