import Link from "next/link";

export default function ReplyPredictPlaceholderPage() {
  return (
    <main className="grid min-h-screen place-items-center px-5 py-10 text-[#231f1c]">
      <section className="w-full max-w-xl rounded-lg border border-[#231f1c]/10 bg-white/82 p-6 text-center shadow-[0_24px_80px_rgba(47,54,45,0.12)]">
        <p className="text-sm font-black text-[#c7654b]">SYNC TEST</p>
        <h1 className="mt-3 text-3xl font-black leading-tight tracking-normal text-[#1f3d35]">
          싱크로율은 페르소나 선택 후 확인해요
        </h1>
        <p className="mt-4 leading-7 text-[#5a514b]">
          하나의 말투로 고정하지 않고, 상대별 AI 페르소나와 Core 성향을 조합해 클론 반응을 비교합니다.
        </p>
        <Link
          href="/clone/result"
          className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-[#1f3d35] px-5 py-3 font-black text-white transition hover:bg-[#172f29]"
        >
          결과와 페르소나 보기
        </Link>
      </section>
    </main>
  );
}
