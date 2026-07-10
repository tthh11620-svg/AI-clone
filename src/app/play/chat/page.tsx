import Link from "next/link";

export default function CloneChatPlaceholderPage() {
  return (
    <main className="grid min-h-screen place-items-center px-5 py-10 text-[#231f1c]">
      <section className="w-full max-w-xl rounded-lg border border-[#231f1c]/10 bg-white/82 p-6 text-center shadow-[0_24px_80px_rgba(47,54,45,0.12)]">
        <p className="text-sm font-black text-[#c7654b]">CLONE PLAYGROUND</p>
        <h1 className="mt-3 text-3xl font-black leading-tight tracking-normal text-[#1f3d35]">
          클론 반응은 결과 화면에서 볼 수 있어요
        </h1>
        <p className="mt-4 leading-7 text-[#5a514b]">
          Core 성향을 만든 뒤 상대별 AI 페르소나를 저장하고, 상황을 던져 내 클론이 얼마나 나 같은지 확인해보세요.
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
