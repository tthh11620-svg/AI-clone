"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { totalQuestionCount } from "@/data/cloneQuestions";
import { countAnswered, isAnswerComplete, sanitizeAnswers } from "@/lib/answerSummary";
import { generateCloneEntertainment } from "@/lib/cloneEntertainment";
import { extractKakaoSpeakers } from "@/lib/kakaoParser";
import { generateCoreProfileJson, isCoreProfileJson } from "@/lib/profileCalculator";
import { getRelationshipOptions } from "@/lib/personaEngine";
import {
  clearAll,
  deletePersonaProfile,
  getAnswerState,
  getPersonaState,
  savePersonaChatResult,
  savePersonaFeedback,
  savePersonaProfile,
  saveProfileJson,
  saveSyncTestResult,
  selectPersonaProfile,
} from "@/lib/storage";
import type {
  AnalyzeToneApiResponse,
  AnswerMap,
  CloneProfileJson,
  PersonaChatApiResponse,
  PersonaChatResult,
  PersonaFeedback,
  PersonaProfile,
  SyncTestApiResponse,
  SyncTestResult,
} from "@/types";

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString("ko-KR", {
    month: "short",
    day: "numeric",
  });
}

function isSuccessToneResponse(response: AnalyzeToneApiResponse): response is Extract<AnalyzeToneApiResponse, { status: "success" }> {
  return response.status === "success";
}

function isSuccessChatResponse(response: PersonaChatApiResponse): response is Extract<PersonaChatApiResponse, { status: "success" }> {
  return response.status === "success";
}

function isSuccessSyncResponse(response: SyncTestApiResponse): response is Extract<SyncTestApiResponse, { status: "success" }> {
  return response.status === "success";
}

export default function ResultPage() {
  const router = useRouter();
  const [answers, setAnswers] = useState<AnswerMap>({});
  const [profileJson, setProfileJson] = useState<CloneProfileJson | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [toastMessage, setToastMessage] = useState("");

  const [personaProfiles, setPersonaProfiles] = useState<PersonaProfile[]>([]);
  const [selectedPersonaId, setSelectedPersonaId] = useState<string | null>(null);
  const [personaName, setPersonaName] = useState("");
  const [relationshipSelect, setRelationshipSelect] = useState("친구");
  const [relationshipCustom, setRelationshipCustom] = useState("");
  const [rawMessages, setRawMessages] = useState("");
  const [targetSpeaker, setTargetSpeaker] = useState("");
  const [personaDescription, setPersonaDescription] = useState("");
  const [personaError, setPersonaError] = useState("");
  const [isAnalyzingTone, setIsAnalyzingTone] = useState(false);

  const [playgroundInput, setPlaygroundInput] = useState("");
  const [chatResult, setChatResult] = useState<PersonaChatResult | null>(null);
  const [chatHistoryByPersona, setChatHistoryByPersona] = useState<Record<string, PersonaChatResult[]>>({});
  const [personaFeedback, setPersonaFeedbackState] = useState<PersonaFeedback[]>([]);
  const [isGeneratingChat, setIsGeneratingChat] = useState(false);
  const [chatError, setChatError] = useState("");

  const [syncSituation, setSyncSituation] = useState("");
  const [syncUserAnswer, setSyncUserAnswer] = useState("");
  const [syncResult, setSyncResult] = useState<SyncTestResult | null>(null);
  const [syncTestHistory, setSyncTestHistory] = useState<SyncTestResult[]>([]);
  const [isRunningSync, setIsRunningSync] = useState(false);
  const [syncError, setSyncError] = useState("");

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) {
        return;
      }

      const savedState = getAnswerState();
      const safeAnswers = sanitizeAnswers(savedState.answers);
      setAnswers(safeAnswers);

      if (isCoreProfileJson(savedState.profileJson)) {
        setProfileJson(savedState.profileJson);
      } else if (isAnswerComplete(safeAnswers)) {
        try {
          const nextProfileJson = generateCoreProfileJson(safeAnswers);
          saveProfileJson(nextProfileJson);
          setProfileJson(nextProfileJson);
        } catch (caught) {
          setError(caught instanceof Error ? caught.message : "결과를 만들 수 없어요.");
        }
      }

      const personaState = getPersonaState();
      setPersonaProfiles(personaState.personaProfiles);
      setSelectedPersonaId(personaState.selectedPersonaId);
      setChatHistoryByPersona(personaState.chatHistoryByPersona);
      setPersonaFeedbackState(personaState.personaFeedback);
      setPlaygroundInput(personaState.lastPlaygroundInput);
      setSyncSituation(personaState.lastSyncSituation);
      setSyncUserAnswer(personaState.lastSyncUserAnswer);
      setSyncTestHistory(personaState.syncTestHistory);
      setChatResult(Object.values(personaState.chatHistoryByPersona).flat()[0] ?? null);
      setSyncResult(personaState.syncTestHistory[0] ?? null);
      setLoaded(true);
    });

    return () => {
      active = false;
    };
  }, []);

  const answeredCount = useMemo(() => countAnswered(answers), [answers]);
  const complete = useMemo(() => isAnswerComplete(answers), [answers]);
  const entertainment = useMemo(() => (profileJson ? generateCloneEntertainment(profileJson) : null), [profileJson]);
  const selectedPersona = useMemo(
    () => personaProfiles.find((persona) => persona.id === selectedPersonaId) ?? null,
    [personaProfiles, selectedPersonaId],
  );
  const relationshipLabel = relationshipCustom.trim() || relationshipSelect;
  const speakerOptions = useMemo(() => extractKakaoSpeakers(rawMessages), [rawMessages]);
  const targetSpeakerFound = !targetSpeaker.trim() || speakerOptions.length === 0 || speakerOptions.includes(targetSpeaker.trim());
  const selectedPersonaHistory = selectedPersonaId ? (chatHistoryByPersona[selectedPersonaId] ?? []) : [];

  async function copyText(value: string, successMessage: string) {
    setToastMessage("");
    try {
      await navigator.clipboard.writeText(value);
      setToastMessage(successMessage);
    } catch {
      setToastMessage("복사에 실패했어요. 화면에서 직접 선택해 주세요.");
    }
  }

  function restartTest() {
    clearAll();
    router.push("/create/questions");
  }

  function handleSelectPersona(personaId: string) {
    const nextState = selectPersonaProfile(personaId || null);
    setSelectedPersonaId(nextState.selectedPersonaId);
    setPersonaProfiles(nextState.personaProfiles);
  }

  function handleDeletePersona(personaId: string) {
    const nextState = deletePersonaProfile(personaId);
    setPersonaProfiles(nextState.personaProfiles);
    setSelectedPersonaId(nextState.selectedPersonaId);
    setChatHistoryByPersona(nextState.chatHistoryByPersona);
    setToastMessage("AI 페르소나를 삭제했어요.");
  }

  async function handleAnalyzePersona(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPersonaError("");
    setToastMessage("");

    if (!personaName.trim()) {
      setPersonaError("AI 페르소나 이름을 입력해주세요.");
      return;
    }
    if (!relationshipLabel.trim()) {
      setPersonaError("관계 유형을 입력해주세요.");
      return;
    }
    if (!rawMessages.trim()) {
      setPersonaError("카카오톡 대화 내용을 붙여넣어 주세요.");
      return;
    }
    if (!targetSpeaker.trim()) {
      setPersonaError("이 대화에서 내 이름이 어떻게 표시되는지 입력해주세요.");
      return;
    }

    setIsAnalyzingTone(true);
    try {
      const response = await fetch("/api/analyze-tone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          personaName,
          relationshipLabel,
          rawMessages,
          targetSpeaker,
          userDescription: personaDescription,
        }),
      });
      const data = (await response.json()) as AnalyzeToneApiResponse;

      if (!response.ok || !isSuccessToneResponse(data)) {
        setPersonaError(data.status === "error" ? data.message : "말투 분석에 실패했어요.");
        return;
      }

      const nextState = savePersonaProfile(data.personaProfile);
      setPersonaProfiles(nextState.personaProfiles);
      setSelectedPersonaId(nextState.selectedPersonaId);
      setChatHistoryByPersona(nextState.chatHistoryByPersona);
      setPersonaFeedbackState(nextState.personaFeedback);
      setPersonaName("");
      setRawMessages("");
      setTargetSpeaker("");
      setPersonaDescription("");
      setRelationshipCustom("");
      setToastMessage(data.warnings?.[0] ?? "AI 페르소나를 만들었어요. 이제 클론 반응을 테스트해보세요.");
    } catch {
      setPersonaError("말투 분석 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setIsAnalyzingTone(false);
    }
  }

  async function handleGenerateChat() {
    setChatError("");
    setToastMessage("");

    if (!profileJson || !selectedPersona || !playgroundInput.trim()) {
      setChatError("사용할 페르소나와 상황을 먼저 입력해주세요.");
      return;
    }

    setIsGeneratingChat(true);
    try {
      const response = await fetch("/api/persona-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profileJson,
          personaProfile: selectedPersona,
          userMessage: playgroundInput,
          mode: "playground",
        }),
      });
      const data = (await response.json()) as PersonaChatApiResponse;

      if (!response.ok || !isSuccessChatResponse(data)) {
        setChatError(data.status === "error" ? data.message : "클론 반응을 만들지 못했어요.");
        return;
      }

      const result: PersonaChatResult = {
        status: "success",
        personaId: selectedPersona.id,
        input: playgroundInput,
        reply: data.reply,
        innerThought: data.innerThought,
        syncPoint: data.syncPoint,
        createdAt: new Date().toISOString(),
      };
      const nextState = savePersonaChatResult(result);
      setChatResult(result);
      setChatHistoryByPersona(nextState.chatHistoryByPersona);
      setToastMessage("클론 반응이 나왔어요.");
    } catch {
      setChatError("클론 반응 생성 중 문제가 생겼어요.");
    } finally {
      setIsGeneratingChat(false);
    }
  }

  function handleFeedback(feedback: PersonaFeedback["feedback"]) {
    if (!chatResult) {
      return;
    }

    const nextFeedback: PersonaFeedback = {
      personaId: chatResult.personaId,
      input: chatResult.input,
      reply: chatResult.reply,
      feedback,
      createdAt: new Date().toISOString(),
    };
    const nextState = savePersonaFeedback(nextFeedback);
    setPersonaFeedbackState(nextState.personaFeedback);
    setToastMessage(feedback === "like" ? "좋아요. 이 반응은 나중에 개선 힌트로 쓸 수 있어요." : "기록했어요. 다음엔 더 닮게 조정할 수 있어요.");
  }

  async function handleRunSyncTest() {
    setSyncError("");
    setToastMessage("");

    if (!profileJson || !selectedPersona || !syncSituation.trim() || !syncUserAnswer.trim()) {
      setSyncError("페르소나, 상황, 내가 실제로 쓸 말을 모두 입력해주세요.");
      return;
    }

    setIsRunningSync(true);
    try {
      const response = await fetch("/api/sync-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profileJson,
          personaProfile: selectedPersona,
          situation: syncSituation,
          userAnswer: syncUserAnswer,
        }),
      });
      const data = (await response.json()) as SyncTestApiResponse;

      if (!response.ok || !isSuccessSyncResponse(data)) {
        setSyncError(data.status === "error" ? data.message : "싱크로율을 계산하지 못했어요.");
        return;
      }

      const result: SyncTestResult = {
        status: "success",
        personaId: selectedPersona.id,
        situation: syncSituation,
        userAnswer: syncUserAnswer,
        cloneAnswer: data.cloneAnswer,
        syncScore: data.syncScore,
        verdict: data.verdict,
        comparisonPoints: data.comparisonPoints,
        funnyComment: data.funnyComment,
        createdAt: new Date().toISOString(),
      };
      const nextState = saveSyncTestResult(result);
      setSyncResult(result);
      setSyncTestHistory(nextState.syncTestHistory);
      setToastMessage("싱크로율이 나왔어요.");
    } catch {
      setSyncError("싱크로율 테스트 중 문제가 생겼어요.");
    } finally {
      setIsRunningSync(false);
    }
  }

  if (!loaded) {
    return (
      <main className="grid min-h-screen place-items-center px-5 text-[#231f1c]">
        <p className="font-bold text-[#1f3d35]">AI클론 결과를 불러오는 중...</p>
      </main>
    );
  }

  if (!complete || !profileJson || !entertainment) {
    return (
      <main className="grid min-h-screen place-items-center px-5 text-[#231f1c]">
        <section className="w-full max-w-md rounded-lg border border-[#231f1c]/10 bg-white/80 p-5 text-center">
          <h1 className="text-2xl font-black text-[#1f3d35]">아직 클론을 만들 수 없어요</h1>
          <p className="mt-3 text-sm leading-6 text-[#5a514b]">
            현재 {answeredCount}/{totalQuestionCount}개 선택이 저장되어 있어요. 모든 문항을 끝내면 싱크로율 테스트가 열립니다.
          </p>
          {error ? <p className="mt-3 text-sm font-black text-[#c7654b]">{error}</p> : null}
          <Link
            href="/create/questions"
            className="mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-[#1f3d35] px-5 py-3 font-black text-white"
          >
            테스트 계속하기
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen px-5 py-6 text-[#231f1c]">
      <section className="mx-auto w-full max-w-6xl pt-12 sm:pt-6">
        <div className="rounded-lg bg-[#1f3d35] p-6 text-white shadow-[0_24px_80px_rgba(47,54,45,0.16)]">
          <p className="text-sm font-bold text-[#f4b49d]">AI 클론 싱크로율 테스트</p>
          <h1 className="mt-3 text-4xl font-black leading-tight tracking-normal">
            AI가 진짜 나처럼 반응할까?
          </h1>
          <p className="mt-4 max-w-3xl text-lg leading-8 text-[#e7f2eb]">
            24개의 선택으로 만든 Core 성향과 카카오톡 대화 기반 말투 페르소나를 조합해, 내 클론이 얼마나 나 같은지 놀아보는 서비스예요.
          </p>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg bg-white/12 p-4">
              <p className="text-sm text-[#e7f2eb]">클론 별명</p>
              <p className="mt-1 text-2xl font-black">{entertainment.nickname}</p>
            </div>
            <div className="rounded-lg bg-white/12 p-4">
              <p className="text-sm text-[#e7f2eb]">저장한 페르소나</p>
              <p className="mt-1 font-mono text-3xl font-black">{personaProfiles.length}</p>
            </div>
            <div className="rounded-lg bg-white/12 p-4">
              <p className="text-sm text-[#e7f2eb]">내가 고른 선택</p>
              <p className="mt-1 font-mono text-3xl font-black">
                {answeredCount}/{totalQuestionCount}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <Link
            href="/create/questions"
            className="inline-flex min-h-12 items-center justify-center rounded-lg bg-[#c7654b] px-5 py-3 text-center font-black text-white"
          >
            선택 다시 보기
          </Link>
          <button
            type="button"
            onClick={restartTest}
            className="min-h-12 rounded-lg border border-[#231f1c]/15 bg-white/76 px-5 py-3 font-black text-[#1f3d35]"
          >
            처음부터 다시 테스트하기
          </button>
        </div>
        {toastMessage ? <p className="mt-3 text-sm font-black text-[#c7654b]">{toastMessage}</p> : null}

        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <a
            href="#sync-test"
            className="inline-flex min-h-12 items-center justify-center rounded-lg bg-[#1f3d35] px-5 py-3 text-center font-black text-white"
          >
            내 클론 싱크로율 테스트 하러가기
          </a>
          <a
            href="#persona-maker"
            className="inline-flex min-h-12 items-center justify-center rounded-lg border border-[#1f3d35]/20 bg-white px-5 py-3 text-center font-black text-[#1f3d35]"
          >
            카카오톡 말투 페르소나 만들기
          </a>
        </div>

        <section className="mt-8 grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
          <article className="rounded-lg border border-[#231f1c]/10 bg-white/82 p-5 shadow-sm">
            <p className="text-sm font-black text-[#c7654b]">오늘의 클론</p>
            <h2 className="mt-2 text-3xl font-black text-[#1f3d35]">{entertainment.nickname}</h2>
            <p className="mt-3 text-lg font-bold leading-8 text-[#231f1c]">{entertainment.oneLineSummary}</p>
            <div className="mt-5 rounded-lg bg-[#fbfaf6] p-4">
              <p className="text-sm font-black text-[#c7654b]">내 클론 명대사</p>
              <p className="mt-2 text-2xl font-black leading-9 text-[#1f3d35]">“{entertainment.signatureQuote}”</p>
            </div>
          </article>

          <article className="rounded-lg border border-[#231f1c]/10 bg-[#fbfaf6] p-5">
            <h2 className="text-xl font-black text-[#1f3d35]">들키면 아픈 포인트</h2>
            <div className="mt-4 grid gap-3">
              {entertainment.painPoints.map((point) => (
                <p key={point} className="rounded-lg bg-white px-4 py-3 text-sm font-bold leading-6 text-[#5a514b]">
                  {point}
                </p>
              ))}
            </div>
          </article>
        </section>

        <section className="mt-8 grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
          <article className="rounded-lg border border-[#231f1c]/10 bg-white/82 p-5 shadow-sm">
            <h2 className="text-xl font-black text-[#1f3d35]">강하게 드러나는 패턴</h2>
            <div className="mt-4 grid gap-3">
              {entertainment.dominantPatterns.slice(0, 3).map((pattern) => (
                <p key={pattern} className="rounded-lg bg-[#fbfaf6] px-4 py-3 text-sm font-bold leading-6 text-[#5a514b]">
                  {pattern}
                </p>
              ))}
            </div>
          </article>
          <article className="rounded-lg border border-[#231f1c]/10 bg-white/82 p-5 shadow-sm">
            <h2 className="text-xl font-black text-[#1f3d35]">상황별 내 클론 반응 예시</h2>
            <p className="mt-4 rounded-lg bg-[#1f3d35] px-4 py-4 text-lg font-black leading-8 text-white">
              “{entertainment.conversationExample}”
            </p>
            <p className="mt-3 text-sm font-semibold leading-6 text-[#5a514b]">
              이 예시는 Core 성향만으로 만든 반응이에요. 아래에서 카카오톡 말투 페르소나를 만들면 상대별 말투가 더해집니다.
            </p>
          </article>
        </section>

        <section id="persona-maker" className="mt-8 scroll-mt-20 rounded-lg border border-[#231f1c]/10 bg-white/82 p-5 shadow-sm">
          <div className="grid gap-5 lg:grid-cols-[1fr_0.9fr]">
            <article>
              <h2 className="text-2xl font-black text-[#1f3d35]">카카오톡 대화로 말투 학습하기</h2>
              <p className="mt-2 text-sm font-semibold leading-6 text-[#5a514b]">
                카카오톡 대화 내보내기(.txt) 내용을 붙여넣으면, 그 대화 안에서 내가 어떤 말투로 반응하는지 분석해 AI 페르소나를 만들 수 있어요.
              </p>
              <p className="mt-2 text-sm font-semibold leading-6 text-[#5a514b]">
                친구와의 대화, 연인과의 대화, 부모님과의 대화, 교수님과의 대화처럼 상대별로 따로 넣으면 더 자연스러운 페르소나가 됩니다.
              </p>
              <p className="mt-3 rounded-lg bg-[#fbfaf6] px-4 py-3 text-xs font-bold leading-5 text-[#7a6258]">
                전화번호, 주소, 계좌번호, 실명 등 민감한 정보는 가능하면 지우고 넣는 것을 권장합니다.
              </p>
            </article>

            <article className="rounded-lg bg-[#1f3d35] p-5 text-white">
              <p className="text-sm font-bold text-[#f4b49d]">상대별 AI 페르소나 만들기</p>
              <h3 className="mt-2 text-2xl font-black">친구 앞의 나, 부모님 앞의 나, 교수님 앞의 나</h3>
              <p className="mt-3 text-sm leading-6 text-[#e7f2eb]">
                사람마다 말투가 달라지는 것처럼, 특정 상대와 나눈 메시지를 중심으로 그 관계에서의 말투를 학습합니다.
              </p>
            </article>
          </div>

          <form onSubmit={handleAnalyzePersona} className="mt-6 grid gap-4">
            <label className="grid gap-2">
              <span className="text-sm font-black text-[#1f3d35]">AI 페르소나 이름</span>
              <input
                value={personaName}
                onChange={(event) => setPersonaName(event.target.value)}
                placeholder="예: 친구A랑 대화할 때, 부모님 연락용, 교수님 메일/카톡 톤"
                className="min-h-12 rounded-lg border border-[#231f1c]/15 bg-white px-4 text-base outline-none transition focus:border-[#c7654b]"
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-[0.72fr_1fr]">
              <label className="grid gap-2">
                <span className="text-sm font-black text-[#1f3d35]">어떤 상대와의 말투인가요?</span>
                <select
                  value={relationshipSelect}
                  onChange={(event) => setRelationshipSelect(event.target.value)}
                  className="min-h-12 rounded-lg border border-[#231f1c]/15 bg-white px-4 text-base font-bold outline-none transition focus:border-[#c7654b]"
                >
                  {getRelationshipOptions().map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-2">
                <span className="text-sm font-black text-[#1f3d35]">직접 입력</span>
                <input
                  value={relationshipCustom}
                  onChange={(event) => setRelationshipCustom(event.target.value)}
                  placeholder="예: 친구 민수, 동아리 선배, 팀장님"
                  className="min-h-12 rounded-lg border border-[#231f1c]/15 bg-white px-4 text-base outline-none transition focus:border-[#c7654b]"
                />
              </label>
            </div>

            <label className="grid gap-2">
              <span className="text-sm font-black text-[#1f3d35]">이 상대와 했던 카카오톡 대화 내용을 붙여넣어 주세요</span>
              <textarea
                value={rawMessages}
                onChange={(event) => setRawMessages(event.target.value)}
                placeholder="[김민수] [오후 3:21] 뭐해?
[나] [오후 3:22] 집인데 왜 ㅋㅋ"
                className="min-h-40 rounded-lg border border-[#231f1c]/15 bg-white px-4 py-3 text-base leading-7 outline-none transition focus:border-[#c7654b]"
              />
            </label>

            <div className="grid gap-3 lg:grid-cols-[0.85fr_1fr]">
              <label className="grid gap-2">
                <span className="text-sm font-black text-[#1f3d35]">분석 대상 선택</span>
                <select
                  value={speakerOptions.includes(targetSpeaker) ? targetSpeaker : ""}
                  onChange={(event) => setTargetSpeaker(event.target.value)}
                  disabled={speakerOptions.length === 0}
                  className="min-h-12 rounded-lg border border-[#231f1c]/15 bg-white px-4 text-base font-bold outline-none transition focus:border-[#c7654b] disabled:opacity-50"
                >
                  <option value="">자동 추출된 이름 선택</option>
                  {speakerOptions.map((speaker) => (
                    <option key={speaker} value={speaker}>
                      {speaker}
                    </option>
                  ))}
                </select>
              </label>

              <label className="grid gap-2">
                <span className="text-sm font-black text-[#1f3d35]">이 대화에서 내 이름은 어떻게 표시되나요?</span>
                <input
                  value={targetSpeaker}
                  onChange={(event) => setTargetSpeaker(event.target.value)}
                  placeholder="예: 김민수, 나, 홍길동, sh k"
                  className="min-h-12 rounded-lg border border-[#231f1c]/15 bg-white px-4 text-base outline-none transition focus:border-[#c7654b]"
                />
                <span className="text-xs font-semibold leading-5 text-[#5a514b]">
                  카카오톡 내보내기 파일에서 내가 보낸 메시지의 이름을 입력해주세요. 이 이름의 메시지만 분석합니다.
                </span>
              </label>
            </div>

            {rawMessages.trim() && targetSpeaker.trim() && !targetSpeakerFound ? (
              <p className="rounded-lg bg-[#fff3ec] px-4 py-3 text-sm font-bold leading-6 text-[#c7654b]">
                “{targetSpeaker}” 이름을 자동 추출 목록에서 찾지 못했어요. 철자를 확인하거나 그대로 진행할 수 있어요.
              </p>
            ) : null}

            <label className="grid gap-2">
              <span className="text-sm font-black text-[#1f3d35]">이 페르소나에 대해 추가로 설명할 내용이 있나요?</span>
              <input
                value={personaDescription}
                onChange={(event) => setPersonaDescription(event.target.value)}
                placeholder="예: 이 친구랑은 장난을 많이 치는 편, 부모님께는 걱정 안 시키려고 부드럽게 말하는 편"
                className="min-h-12 rounded-lg border border-[#231f1c]/15 bg-white px-4 text-base outline-none transition focus:border-[#c7654b]"
              />
            </label>

            {personaError ? <p className="text-sm font-black text-[#c7654b]">{personaError}</p> : null}

            <button
              type="submit"
              disabled={isAnalyzingTone || !personaName.trim() || !relationshipLabel.trim() || !rawMessages.trim() || !targetSpeaker.trim()}
              className="min-h-12 rounded-lg bg-[#c7654b] px-5 py-3 font-black text-white transition hover:bg-[#ad533d] disabled:opacity-40"
            >
              {isAnalyzingTone ? "말투 분석 중..." : "말투 분석하고 페르소나 만들기"}
            </button>
          </form>
        </section>

        <section className="mt-8 grid gap-5 lg:grid-cols-[0.85fr_1.15fr]">
          <article className="rounded-lg border border-[#231f1c]/10 bg-white/82 p-5 shadow-sm">
            <h2 className="text-2xl font-black text-[#1f3d35]">내 AI 페르소나들</h2>
            {personaProfiles.length === 0 ? (
              <p className="mt-4 rounded-lg bg-[#fbfaf6] px-4 py-5 text-sm font-semibold leading-6 text-[#5a514b]">
                먼저 카카오톡 대화로 페르소나를 만들어주세요.
              </p>
            ) : (
              <div className="mt-4 grid gap-3">
                {personaProfiles.map((persona) => (
                  <article
                    key={persona.id}
                    className={`rounded-lg border p-4 ${
                      selectedPersonaId === persona.id
                        ? "border-[#1f3d35] bg-[#e7f2eb]"
                        : "border-[#231f1c]/10 bg-[#fbfaf6]"
                    }`}
                  >
                    <h3 className="text-lg font-black text-[#1f3d35]">{persona.name}</h3>
                    <p className="mt-1 text-sm font-black text-[#c7654b]">{persona.relationshipLabel}</p>
                    <p className="mt-2 text-sm font-semibold leading-6 text-[#5a514b]">
                      {persona.sourceSummary || "말투 요약을 준비 중이에요."}
                    </p>
                    <p className="mt-2 text-xs font-semibold text-[#5a514b]">
                      {persona.confidence === "high" ? "학습 재료 충분" : persona.confidence === "medium" ? "학습 재료 보통" : "학습 재료 적음"} · {formatDate(persona.createdAt)}
                    </p>
                    <div className="mt-4 grid gap-2 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => handleSelectPersona(persona.id)}
                        className="min-h-10 rounded-lg bg-[#1f3d35] px-3 py-2 text-sm font-black text-white"
                      >
                        이 페르소나로 놀기
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePersona(persona.id)}
                        className="min-h-10 rounded-lg border border-[#c7654b]/25 bg-white px-3 py-2 text-sm font-black text-[#c7654b]"
                      >
                        삭제
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </article>

          <article className="rounded-lg border border-[#231f1c]/10 bg-[#1f3d35] p-5 text-white shadow-sm">
            <p className="text-sm font-bold text-[#f4b49d]">PLAYGROUND</p>
            <h2 className="mt-2 text-2xl font-black">내 클론이 진짜 나처럼 말할까?</h2>
            <p className="mt-2 text-sm font-semibold leading-6 text-[#e7f2eb]">
              상황을 던져보면 선택한 AI 페르소나가 그 관계에서의 내 말투로 반응합니다.
            </p>

            <label className="mt-5 grid gap-2">
              <span className="text-sm font-black text-[#f4b49d]">사용할 페르소나</span>
              <select
                value={selectedPersonaId ?? ""}
                onChange={(event) => handleSelectPersona(event.target.value)}
                className="min-h-12 rounded-lg border border-white/20 bg-white px-4 text-base font-bold text-[#1f3d35] outline-none"
              >
                <option value="">먼저 AI 페르소나를 선택해주세요</option>
                {personaProfiles.map((persona) => (
                  <option key={persona.id} value={persona.id}>
                    {persona.name} · {persona.relationshipLabel}
                  </option>
                ))}
              </select>
            </label>

            <label className="mt-4 grid gap-2">
              <span className="text-sm font-black text-[#f4b49d]">상황을 던져보세요</span>
              <textarea
                value={playgroundInput}
                onChange={(event) => setPlaygroundInput(event.target.value)}
                placeholder="예: 친구가 약속 30분 전에 못 온다고 했어. 내 클론은 뭐라고 할까?"
                className="min-h-28 rounded-lg border border-white/20 bg-white px-4 py-3 text-base leading-7 text-[#231f1c] outline-none"
              />
            </label>

            {chatError ? <p className="mt-3 text-sm font-black text-[#f4b49d]">{chatError}</p> : null}

            <button
              type="button"
              onClick={handleGenerateChat}
              disabled={isGeneratingChat || !selectedPersona || !playgroundInput.trim()}
              className="mt-5 min-h-12 w-full rounded-lg bg-[#c7654b] px-5 py-3 font-black text-white transition hover:bg-[#ad533d] disabled:opacity-40"
            >
              {isGeneratingChat ? "클론 생각 중..." : "클론 반응 보기"}
            </button>

            {chatResult ? (
              <div className="mt-5 grid gap-3">
                <div className="rounded-lg bg-white/12 p-4">
                  <p className="text-sm font-black text-[#f4b49d]">AI클론 반응</p>
                  <p className="mt-2 text-xl font-black leading-8">{chatResult.reply}</p>
                </div>
                <div className="rounded-lg bg-white/12 p-4">
                  <p className="text-sm font-black text-[#f4b49d]">속으로는 이런 느낌</p>
                  <p className="mt-2 text-sm leading-6 text-[#e7f2eb]">{chatResult.innerThought}</p>
                </div>
                <div className="rounded-lg bg-white/12 p-4">
                  <p className="text-sm font-black text-[#f4b49d]">닮은 포인트</p>
                  <p className="mt-2 text-sm leading-6 text-[#e7f2eb]">{chatResult.syncPoint}</p>
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => handleFeedback("like")}
                    className="min-h-10 rounded-lg bg-white px-3 py-2 text-sm font-black text-[#1f3d35]"
                  >
                    진짜 나 같음
                  </button>
                  <button
                    type="button"
                    onClick={() => handleFeedback("dislike")}
                    className="min-h-10 rounded-lg bg-white px-3 py-2 text-sm font-black text-[#1f3d35]"
                  >
                    좀 다름
                  </button>
                  <button
                    type="button"
                    onClick={() => void copyText(chatResult.reply, "클론 반응을 복사했어요.")}
                    className="min-h-10 rounded-lg border border-white/30 px-3 py-2 text-sm font-black text-white"
                  >
                    반응 복사
                  </button>
                </div>
              </div>
            ) : null}
          </article>
        </section>

        <section id="sync-test" className="mt-8 scroll-mt-20 rounded-lg border border-[#231f1c]/10 bg-white/82 p-5 shadow-sm">
          <h2 className="text-2xl font-black text-[#1f3d35]">클론 싱크로율 테스트</h2>
          <p className="mt-2 text-sm font-semibold leading-6 text-[#5a514b]">
            같은 상황에 대해 내가 쓴 말과 AI클론 반응을 비교해 싱크로율을 확인해보세요.
          </p>

          <div className="mt-5 grid gap-4 lg:grid-cols-2">
            <label className="grid gap-2">
              <span className="text-sm font-black text-[#1f3d35]">상황</span>
              <textarea
                value={syncSituation}
                onChange={(event) => setSyncSituation(event.target.value)}
                placeholder="예: 갑자기 술 마시자는 친구에게 오늘은 피곤해서 못 간다고 말해야 함"
                className="min-h-28 rounded-lg border border-[#231f1c]/15 bg-white px-4 py-3 text-base leading-7 outline-none transition focus:border-[#c7654b]"
              />
            </label>
            <label className="grid gap-2">
              <span className="text-sm font-black text-[#1f3d35]">내가 실제로 쓸 말</span>
              <textarea
                value={syncUserAnswer}
                onChange={(event) => setSyncUserAnswer(event.target.value)}
                placeholder="예: 아 오늘은 진짜 피곤해서 힘들 듯 ㅋㅋ 다음에 가자"
                className="min-h-28 rounded-lg border border-[#231f1c]/15 bg-white px-4 py-3 text-base leading-7 outline-none transition focus:border-[#c7654b]"
              />
            </label>
          </div>

          {syncError ? <p className="mt-3 text-sm font-black text-[#c7654b]">{syncError}</p> : null}

          <button
            type="button"
            onClick={handleRunSyncTest}
            disabled={isRunningSync || !selectedPersona || !syncSituation.trim() || !syncUserAnswer.trim()}
            className="mt-5 min-h-12 w-full rounded-lg bg-[#c7654b] px-5 py-3 font-black text-white transition hover:bg-[#ad533d] disabled:opacity-40"
          >
            {isRunningSync ? "싱크로율 계산 중..." : "싱크로율 확인하기"}
          </button>

          {syncResult ? (
            <div className="mt-6 grid gap-4 lg:grid-cols-[0.75fr_1fr]">
              <article className="rounded-lg bg-[#1f3d35] p-5 text-white">
                <p className="text-sm font-bold text-[#f4b49d]">SYNC SCORE</p>
                <p className="mt-2 font-mono text-6xl font-black">{syncResult.syncScore}%</p>
                <h3 className="mt-3 text-2xl font-black">{syncResult.verdict}</h3>
                <p className="mt-3 text-sm leading-6 text-[#e7f2eb]">{syncResult.funnyComment}</p>
              </article>
              <article className="rounded-lg bg-[#fbfaf6] p-5">
                <p className="text-sm font-black text-[#c7654b]">AI클론은 이렇게 말했어요</p>
                <p className="mt-2 text-xl font-black leading-8 text-[#1f3d35]">“{syncResult.cloneAnswer}”</p>
                <div className="mt-4 grid gap-2">
                  {syncResult.comparisonPoints.map((point) => (
                    <p key={point} className="rounded-lg bg-white px-4 py-3 text-sm font-bold leading-6 text-[#5a514b]">
                      {point}
                    </p>
                  ))}
                </div>
              </article>
            </div>
          ) : null}
        </section>

        {(selectedPersonaHistory.length > 0 || syncTestHistory.length > 0 || personaFeedback.length > 0) && (
          <section className="mt-8 grid gap-4 lg:grid-cols-3">
            <article className="rounded-lg border border-[#231f1c]/10 bg-[#fbfaf6] p-5">
              <h2 className="text-lg font-black text-[#1f3d35]">최근 클론 반응</h2>
              <p className="mt-2 text-sm font-semibold leading-6 text-[#5a514b]">
                {selectedPersonaHistory[0]?.reply ?? "선택한 페르소나의 기록이 아직 없어요."}
              </p>
            </article>
            <article className="rounded-lg border border-[#231f1c]/10 bg-[#fbfaf6] p-5">
              <h2 className="text-lg font-black text-[#1f3d35]">최근 싱크로율</h2>
              <p className="mt-2 text-sm font-semibold leading-6 text-[#5a514b]">
                {syncTestHistory[0] ? `${syncTestHistory[0].syncScore}% · ${syncTestHistory[0].verdict}` : "아직 테스트 기록이 없어요."}
              </p>
            </article>
            <article className="rounded-lg border border-[#231f1c]/10 bg-[#fbfaf6] p-5">
              <h2 className="text-lg font-black text-[#1f3d35]">피드백 기록</h2>
              <p className="mt-2 text-sm font-semibold leading-6 text-[#5a514b]">
                {personaFeedback.length > 0 ? `${personaFeedback.length}개 반응 피드백 저장됨` : "아직 피드백이 없어요."}
              </p>
            </article>
          </section>
        )}

        <p className="mt-6 text-sm font-semibold leading-6 text-[#5a514b]">
          이 서비스는 Q&A 응답과 사용자가 넣은 메시지 예시를 바탕으로 만든 오락형 AI클론 테스트입니다. 실제 성격을 확정하지 않아요.
        </p>
      </section>
    </main>
  );
}
