"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function HomeButton() {
  const pathname = usePathname();

  if (pathname === "/") {
    return null;
  }

  return (
    <Link
      href="/"
      aria-label="홈으로 돌아가기"
      className="fixed left-4 top-4 z-50 inline-flex min-h-10 items-center justify-center rounded-lg border border-[#1f3d35]/20 bg-white/90 px-3 py-2 text-sm font-black text-[#1f3d35] shadow-sm backdrop-blur transition hover:bg-[#e7f2eb]"
    >
      홈
    </Link>
  );
}
