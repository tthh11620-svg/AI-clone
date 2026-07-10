import Link from "next/link";

export default function LegacyCreateEntryPage() {
  return (
    <main className="grid min-h-screen place-items-center px-5 py-10 text-[#231f1c]">
      <section className="w-full max-w-xl rounded-lg border border-[#231f1c]/10 bg-white/82 p-6 text-center shadow-[0_24px_80px_rgba(47,54,45,0.12)]">
        <p className="text-sm font-black text-[#c7654b]">STEP 1</p>
        <h1 className="mt-3 text-3xl font-black leading-tight tracking-normal text-[#1f3d35]">
          이제 바로 밸런스 테스트로 시작해요
        </h1>
        <p className="mt-4 leading-7 text-[#5a514b]">
          별도 개인정보 입력 없이 24개의 A/B 선택만으로 AI 클론의 응답 데이터를 준비합니다.
        </p>
        <Link
          href="/create/questions"
          className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-[#1f3d35] px-5 py-3 font-black text-white transition hover:bg-[#172f29]"
        >
          테스트 시작하기
        </Link>
      </section>
    </main>
  );
}
