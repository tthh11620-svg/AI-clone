import Link from "next/link";

export default function ComparisonPlaceholderPage() {
  return (
    <main className="grid min-h-screen place-items-center px-5 py-10 text-[#231f1c]">
      <section className="w-full max-w-xl rounded-lg border border-[#231f1c]/10 bg-white/82 p-6 text-center shadow-[0_24px_80px_rgba(47,54,45,0.12)]">
        <p className="text-sm font-black text-[#c7654b]">COMING LATER</p>
        <h1 className="mt-3 text-3xl font-black leading-tight tracking-normal text-[#1f3d35]">
          친구 비교 기능은 잠시 보류했어요
        </h1>
        <p className="mt-4 leading-7 text-[#5a514b]">
          지금 MVP에서는 다른 사람과 비교하기보다, 내 24문항 응답 데이터를 먼저 정확하게 저장하는 데 집중합니다.
        </p>
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <Link
            href="/create/questions"
            className="inline-flex min-h-12 items-center justify-center rounded-lg bg-[#1f3d35] px-5 py-3 font-black text-white transition hover:bg-[#172f29]"
          >
            테스트 시작하기
          </Link>
          <Link
            href="/clone/result"
            className="inline-flex min-h-12 items-center justify-center rounded-lg border border-[#1f3d35]/25 bg-white px-5 py-3 font-black text-[#1f3d35] transition hover:bg-[#fbfaf6]"
          >
            응답 보기
          </Link>
        </div>
      </section>
    </main>
  );
}
