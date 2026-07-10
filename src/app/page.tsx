import Link from "next/link";

const flow = [
  {
    title: "Core 성향 만들기",
    body: "24문항 Q&A로 판단 기준과 반응 방향을 먼저 만듭니다.",
  },
  {
    title: "상대별 AI 페르소나",
    body: "연인, 친구, 부모님, 교수님 등 특정 상대와의 메시지로 관계별 말투를 저장합니다.",
  },
  {
    title: "클론 반응 테스트",
    body: "상황을 던지고 내 클론이 얼마나 나처럼 반응하는지 확인합니다.",
  },
];

export default function Home() {
  return (
    <main className="min-h-screen px-5 py-6 text-[#231f1c] sm:px-8">
      <section className="mx-auto flex min-h-[88vh] w-full max-w-6xl flex-col justify-center gap-8 lg:grid lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
        <div className="max-w-2xl">
          <p className="mb-4 inline-flex rounded-lg border border-[#29483d]/20 bg-[#e7f2eb] px-3 py-1 text-sm font-semibold text-[#29483d]">
            오락형 AI클론 싱크로율 테스트
          </p>
          <h1 className="text-5xl font-black leading-tight tracking-normal text-[#1c2520] sm:text-6xl">
            내 AI클론이 진짜 나처럼 반응할까?
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-8 text-[#5a514b]">
            24문항 Q&A로 Core 성향을 만들고, 카카오톡 대화 기반 말투 페르소나로 내 클론의 싱크로율을 테스트해보세요.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/create/questions"
              className="inline-flex min-h-12 items-center justify-center rounded-lg bg-[#1f3d35] px-6 py-3 text-base font-bold text-white shadow-sm transition hover:bg-[#172f29]"
            >
              테스트 시작하기
            </Link>
            <Link
              href="/clone/result"
              className="inline-flex min-h-12 items-center justify-center rounded-lg border border-[#1f3d35]/25 bg-white/70 px-6 py-3 text-base font-bold text-[#1f3d35] transition hover:bg-white"
            >
              결과와 페르소나 보기
            </Link>
          </div>
        </div>

        <div className="rounded-lg border border-[#231f1c]/10 bg-white/76 p-4 shadow-[0_24px_80px_rgba(47,54,45,0.14)] backdrop-blur">
          <div className="rounded-lg bg-[#1f3d35] p-5 text-white">
            <p className="text-sm font-semibold text-[#f4b49d]">CORE + PERSONA + SYNC</p>
            <h2 className="mt-3 text-3xl font-black tracking-normal">친구 앞의 나, 부모님 앞의 나</h2>
            <p className="mt-3 text-sm leading-6 text-[#e7f2eb]">
              같은 사람이어도 상대에 따라 달라지는 말투를 따로 저장하고 비교합니다.
            </p>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {["Core 성향", "연인 톤", "친구 톤", "부모님 톤", "업무 톤", "싱크로율"].map((item) => (
              <div
                key={item}
                className="rounded-lg border border-[#231f1c]/10 bg-[#fbfaf6] px-4 py-3 text-sm font-black text-[#1f3d35]"
              >
                {item}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-3 pb-12 md:grid-cols-3">
        {flow.map((item) => (
          <article key={item.title} className="rounded-lg border border-[#231f1c]/10 bg-white/72 p-5">
            <h2 className="text-lg font-black text-[#1f3d35]">{item.title}</h2>
            <p className="mt-2 text-sm leading-6 text-[#5a514b]">{item.body}</p>
          </article>
        ))}
      </section>
    </main>
  );
}
