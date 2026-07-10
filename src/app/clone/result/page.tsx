"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { totalQuestionCount } from "@/data/cloneQuestions";
import { countAnswered, isAnswerComplete, sanitizeAnswers } from "@/lib/answerSummary";
import { extractKakaoSpeakers } from "@/lib/kakaoParser";
import { generateCoreProfileJson, generateCoreThinkingRules, isCoreProfileJson } from "@/lib/profileCalculator";
import { getRelationshipOptions } from "@/lib/personaEngine";
import {
  clearAll,
  clearPersonaChatHistory,
  deletePersonaProfile,
  getAnswerState,
  getPersonaState,
  saveCoreThinkingRules,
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

function buildCoreReport(profileJson: CloneProfileJson) {
  const axes = profileJson.axes;

  return {
    coreSummary: `${axes.values_priority.judgment_style} ${axes.decision_style.behavior_pattern}`,
    judgmentSummary: `${axes.decision_style.thinking_filter} ${axes.values_priority.thinking_filter}`,
    relationshipSummary: `${axes.social_interest.behavior_pattern} ${axes.personality_self.dialogue_rule}`,
    emotionalSummary: `${axes.emotional_response.behavior_pattern} ${axes.emotional_response.dialogue_rule}`,
    dominantPatterns: profileJson.global_summary.dominant_patterns.slice(0, 3),
    situationCards: [
      {
        title: "갑작스러운 제안이 들어왔을 때",
        body: `${axes.lifestyle_daily.behavior_pattern} ${axes.decision_style.dialogue_rule}`,
      },
      {
        title: "서운한 일이 생겼을 때",
        body: `${axes.emotional_response.dialogue_rule} ${axes.personality_self.behavior_pattern}`,
      },
      {
        title: "선택 고민을 할 때",
        body: `${axes.decision_style.judgment_style} ${axes.values_priority.judgment_style}`,
      },
      {
        title: "새로운 사람을 만날 때",
        body: `${axes.social_interest.dialogue_rule} ${axes.emotional_response.behavior_pattern}`,
      },
    ],
  };
}

function buildChatMessages(history: PersonaChatResult[]) {
  return [...history].reverse().flatMap((item) => [
    { role: "user" as const, content: item.input },
    { role: "assistant" as const, content: item.reply },
  ]);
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
        saveCoreThinkingRules(generateCoreThinkingRules(savedState.profileJson));
      } else if (isAnswerComplete(safeAnswers)) {
        try {
          const nextProfileJson = generateCoreProfileJson(safeAnswers);
          saveProfileJson(nextProfileJson);
          saveCoreThinkingRules(generateCoreThinkingRules(nextProfileJson));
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
      setSyncResult(personaState.syncTestHistory[0] ?? null);
      setLoaded(true);
    });

    return () => {
      active = false;
    };
  }, []);

  const answeredCount = useMemo(() => countAnswered(answers), [answers]);
  const complete = useMemo(() => isAnswerComplete(answers), [answers]);
  const coreReport = useMemo(() => (profileJson ? buildCoreReport(profileJson) : null), [profileJson]);
  const selectedPersona = useMemo(
    () => personaProfiles.find((persona) => persona.id === selectedPersonaId) ?? null,
    [personaProfiles, selectedPersonaId],
  );
  const relationshipLabel = relationshipCustom.trim() || relationshipSelect;
  const speakerOptions = useMemo(() => extractKakaoSpeakers(rawMessages), [rawMessages]);
  const targetSpeakerFound = !targetSpeaker.trim() || speakerOptions.length === 0 || speakerOptions.includes(targetSpeaker.trim());
  const selectedPersonaHistory = useMemo(
    () => (selectedPersonaId ? (chatHistoryByPersona[selectedPersonaId] ?? []) : []),
    [chatHistoryByPersona, selectedPersonaId],
  );
  const orderedPersonaHistory = useMemo(() => [...selectedPersonaHistory].reverse(), [selectedPersonaHistory]);
  const selectedPersonaMessages = useMemo(() => buildChatMessages(selectedPersonaHistory), [selectedPersonaHistory]);
  const canAnalyzePersona =
    Boolean(profileJson) &&
    Boolean(personaName.trim()) &&
    Boolean(relationshipLabel.trim()) &&
    Boolean(rawMessages.trim()) &&
    Boolean(targetSpeaker.trim());

  function restartTest() {
    if (
      personaProfiles.length > 0 &&
      !window.confirm("기본 Core를 다시 만들면 기존 AI 클론의 판단 기준과 달라질 수 있어요. 말투 데이터는 유지됩니다. 계속할까요?")
    ) {
      return;
    }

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
    setToastMessage("AI 클론을 삭제했어요.");
  }

  function handleClearChat() {
    if (!selectedPersonaId) {
      return;
    }

    const nextState = clearPersonaChatHistory(selectedPersonaId);
    setChatHistoryByPersona(nextState.chatHistoryByPersona);
    setPlaygroundInput("");
    setToastMessage("이 AI 클론과의 대화 기록을 비웠어요.");
  }

  async function handleAnalyzePersona(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPersonaError("");
    setToastMessage("");

    if (!profileJson) {
      setPersonaError("먼저 24문항 Q&A로 기본 Core를 만들어주세요.");
      return;
    }
    if (!personaName.trim()) {
      setPersonaError("AI 클론 이름을 입력해주세요.");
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
      setToastMessage(data.warnings?.[0] ?? "AI 클론 생성 완료. 이제 바로 대화해볼 수 있어요.");
      window.setTimeout(() => document.getElementById("clone-created")?.scrollIntoView({ behavior: "smooth" }), 80);
    } catch {
      setPersonaError("말투 분석 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setIsAnalyzingTone(false);
    }
  }

  async function handleGenerateChat() {
    setChatError("");
    setToastMessage("");

    const userMessage = playgroundInput.trim();
    if (!profileJson || !selectedPersona || !userMessage) {
      setChatError("사용할 AI 클론과 메시지를 먼저 입력해주세요.");
      return;
    }

    setIsGeneratingChat(true);
    try {
      const messages = [...selectedPersonaMessages.slice(-8), { role: "user" as const, content: userMessage }];
      const response = await fetch("/api/persona-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profileJson,
          coreThinkingRules: generateCoreThinkingRules(profileJson),
          personaProfile: selectedPersona,
          messages,
          userMessage,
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
        input: userMessage,
        reply: data.reply,
        innerThought: data.innerThought,
        syncPoint: data.syncPoint,
        createdAt: new Date().toISOString(),
      };
      const nextState = savePersonaChatResult(result);
      setChatHistoryByPersona(nextState.chatHistoryByPersona);
      setPlaygroundInput("");
      setToastMessage("AI 클론이 답했어요.");
    } catch {
      setChatError("AI 클론 응답 생성 중 문제가 생겼어요.");
    } finally {
      setIsGeneratingChat(false);
    }
  }

  function handleFeedbackForResult(result: PersonaChatResult, feedback: PersonaFeedback["feedback"]) {
    const nextFeedback: PersonaFeedback = {
      personaId: result.personaId,
      userMessage: result.input,
      cloneReply: result.reply,
      input: result.input,
      reply: result.reply,
      feedback,
      createdAt: new Date().toISOString(),
    };
    const nextState = savePersonaFeedback(nextFeedback);
    setPersonaFeedbackState(nextState.personaFeedback);
    setToastMessage(feedback === "like" ? "좋아요. 이 반응을 닮은 반응으로 기록했어요." : "기록했어요. 다음 개선 힌트로 쓸 수 있어요.");
  }

  async function handleRunSyncTest() {
    setSyncError("");
    setToastMessage("");

    if (!profileJson || !selectedPersona || !syncSituation.trim() || !syncUserAnswer.trim()) {
      setSyncError("AI 클론, 상황, 내가 실제로 쓸 말을 모두 입력해주세요.");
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
        <p className="font-bold text-[#1f3d35]">기본 Core 분석을 불러오는 중...</p>
      </main>
    );
  }

  if (!complete || !profileJson || !coreReport) {
    return (
      <main className="grid min-h-screen place-items-center px-5 text-[#231f1c]">
        <section className="w-full max-w-md rounded-lg border border-[#231f1c]/10 bg-white/80 p-5 text-center">
          <h1 className="text-2xl font-black text-[#1f3d35]">아직 기본 Core를 만들 수 없어요</h1>
          <p className="mt-3 text-sm leading-6 text-[#5a514b]">
            현재 {answeredCount}/{totalQuestionCount}개 선택이 저장되어 있어요. 모든 문항을 끝내면 기본 Core 분석이 열립니다.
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
        <section className="rounded-lg bg-[#1f3d35] p-6 text-white shadow-[0_24px_80px_rgba(47,54,45,0.16)]">
          <p className="text-sm font-bold text-[#f4b49d]">STEP 2 · CORE READY</p>
          <h1 className="mt-3 text-4xl font-black leading-tight tracking-normal">기본 Core 분석 완료</h1>
          <p className="mt-4 max-w-3xl text-lg leading-8 text-[#e7f2eb]">
            24개의 선택으로 판단 방식과 반응 기준이 정리됐어요. 아직 AI 클론이 완성된 것은 아니고, 이제 카카오톡 대화로 말투를 학습하면 클론을 만들 수 있습니다.
          </p>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg bg-white/12 p-4">
              <p className="text-sm text-[#e7f2eb]">Core 상태</p>
              <p className="mt-1 text-2xl font-black">분석 완료</p>
            </div>
            <div className="rounded-lg bg-white/12 p-4">
              <p className="text-sm text-[#e7f2eb]">저장한 말투</p>
              <p className="mt-1 font-mono text-3xl font-black">{personaProfiles.length}</p>
            </div>
            <div className="rounded-lg bg-white/12 p-4">
              <p className="text-sm text-[#e7f2eb]">선택한 문항</p>
              <p className="mt-1 font-mono text-3xl font-black">
                {answeredCount}/{totalQuestionCount}
              </p>
            </div>
          </div>
        </section>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <a
            href="#persona-maker"
            className="inline-flex min-h-12 items-center justify-center rounded-lg bg-[#c7654b] px-5 py-3 text-center font-black text-white"
          >
            말투 학습하러 가기
          </a>
          <a
            href="#clone-chat"
            className="inline-flex min-h-12 items-center justify-center rounded-lg bg-[#1f3d35] px-5 py-3 text-center font-black text-white"
          >
            AI 클론과 대화하기
          </a>
          <button
            type="button"
            onClick={restartTest}
            className="min-h-12 rounded-lg border border-[#231f1c]/15 bg-white/76 px-5 py-3 font-black text-[#1f3d35]"
          >
            기본 Core 다시 만들기
          </button>
        </div>
        {toastMessage ? <p className="mt-3 text-sm font-black text-[#c7654b]">{toastMessage}</p> : null}

        <section className="mt-8 grid gap-4 lg:grid-cols-[1fr_1fr]">
          <article className="rounded-lg border border-[#231f1c]/10 bg-white/82 p-5 shadow-sm">
            <p className="text-sm font-black text-[#c7654b]">기본 Core 요약</p>
            <h2 className="mt-2 text-2xl font-black leading-tight text-[#1f3d35]">
              당신의 기본 판단 기준은 이런 흐름을 보입니다
            </h2>
            <p className="mt-4 text-base font-bold leading-8 text-[#5a514b]">{coreReport.coreSummary}</p>
          </article>

          <article className="rounded-lg border border-[#231f1c]/10 bg-[#fbfaf6] p-5">
            <h2 className="text-xl font-black text-[#1f3d35]">강하게 드러나는 반응 패턴</h2>
            <div className="mt-4 grid gap-3">
              {coreReport.dominantPatterns.map((pattern) => (
                <p key={pattern} className="rounded-lg bg-white px-4 py-3 text-sm font-bold leading-6 text-[#5a514b]">
                  {pattern}
                </p>
              ))}
            </div>
          </article>
        </section>

        <section className="mt-6 grid gap-4 lg:grid-cols-3">
          <article className="rounded-lg border border-[#231f1c]/10 bg-white/82 p-5 shadow-sm">
            <h2 className="text-xl font-black text-[#1f3d35]">판단 방식 요약</h2>
            <p className="mt-3 text-sm font-semibold leading-7 text-[#5a514b]">{coreReport.judgmentSummary}</p>
          </article>
          <article className="rounded-lg border border-[#231f1c]/10 bg-white/82 p-5 shadow-sm">
            <h2 className="text-xl font-black text-[#1f3d35]">관계 반응 요약</h2>
            <p className="mt-3 text-sm font-semibold leading-7 text-[#5a514b]">{coreReport.relationshipSummary}</p>
          </article>
          <article className="rounded-lg border border-[#231f1c]/10 bg-white/82 p-5 shadow-sm">
            <h2 className="text-xl font-black text-[#1f3d35]">감정 반응 요약</h2>
            <p className="mt-3 text-sm font-semibold leading-7 text-[#5a514b]">{coreReport.emotionalSummary}</p>
          </article>
        </section>

        <section className="mt-8 rounded-lg border border-[#231f1c]/10 bg-white/82 p-5 shadow-sm">
          <h2 className="text-2xl font-black text-[#1f3d35]">상황별 반응 예시</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {coreReport.situationCards.map((card) => (
              <article key={card.title} className="rounded-lg bg-[#fbfaf6] p-4">
                <h3 className="text-base font-black text-[#c7654b]">{card.title}</h3>
                <p className="mt-2 text-sm font-semibold leading-6 text-[#5a514b]">{card.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-8 rounded-lg border border-[#c7654b]/20 bg-[#fff8f3] p-5 shadow-sm">
          <h2 className="text-2xl font-black text-[#1f3d35]">이제 말투를 학습해 AI 클론을 완성해보세요</h2>
          <p className="mt-3 text-sm font-semibold leading-6 text-[#5a514b]">
            Q&A는 기본 성향 Core를 만들고, 카카오톡 대화는 실제 말투를 만듭니다. 둘을 합치면 특정 상대 앞에서의 나를 닮은 AI 클론을 만들 수 있어요.
          </p>
          <a
            href="#persona-maker"
            className="mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-[#c7654b] px-5 py-3 text-center font-black text-white sm:w-auto"
          >
            카카오톡 대화로 말투 학습하기
          </a>
        </section>

        <section id="persona-maker" className="mt-8 scroll-mt-20 rounded-lg border border-[#231f1c]/10 bg-white/82 p-5 shadow-sm">
          <div className="grid gap-5 lg:grid-cols-[1fr_0.9fr]">
            <article>
              <p className="text-sm font-black text-[#c7654b]">STEP 3 · TONE LEARNING</p>
              <h2 className="mt-2 text-2xl font-black text-[#1f3d35]">카카오톡 대화로 말투 학습하기</h2>
              <p className="mt-2 text-sm font-semibold leading-6 text-[#5a514b]">
                특정 상대와 나눈 대화를 넣으면, 그 관계에서의 내 말투를 AI 페르소나로 만들 수 있어요.
              </p>
              <p className="mt-2 text-sm font-semibold leading-6 text-[#5a514b]">
                카카오톡 대화 내보내기(.txt) 내용을 붙여넣어 주세요. 친구·연인·부모님·교수님처럼 상대별로 따로 넣으면 더 자연스럽습니다.
              </p>
              <p className="mt-3 rounded-lg bg-[#fbfaf6] px-4 py-3 text-xs font-bold leading-5 text-[#7a6258]">
                전화번호, 주소, 계좌번호, 실명 등 민감한 정보는 가능하면 지우고 넣는 것을 권장합니다.
              </p>
            </article>

            <article className="rounded-lg bg-[#1f3d35] p-5 text-white">
              <p className="text-sm font-bold text-[#f4b49d]">AI 클론 추가 생성하기</p>
              <h3 className="mt-2 text-2xl font-black">상대마다 다른 나를 따로 만들 수 있어요</h3>
              <p className="mt-3 text-sm leading-6 text-[#e7f2eb]">
                Core Personality는 하나만 유지하고, 말투 페르소나는 여러 개 만들 수 있습니다. 다른 상대와의 대화로 새 AI 클론을 계속 추가해보세요.
              </p>
            </article>
          </div>

          <form onSubmit={handleAnalyzePersona} className="mt-6 grid gap-4">
            <label className="grid gap-2">
              <span className="text-sm font-black text-[#1f3d35]">AI 클론 이름</span>
              <input
                value={personaName}
                onChange={(event) => setPersonaName(event.target.value)}
                placeholder="예: 친구A랑 말하는 나, 부모님 연락용, 교수님께 말할 때"
                className="min-h-12 rounded-lg border border-[#231f1c]/15 bg-white px-4 text-base outline-none transition focus:border-[#c7654b]"
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-[0.72fr_1fr]">
              <label className="grid gap-2">
                <span className="text-sm font-black text-[#1f3d35]">관계 유형</span>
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
              <span className="text-sm font-black text-[#1f3d35]">카카오톡 대화 내보내기 내용</span>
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
                  카카오톡 대화에는 여러 사람이 섞여 있으므로, 내가 보낸 메시지만 분석하기 위해 내 이름을 입력하거나 선택해야 합니다.
                </span>
              </label>
            </div>

            {rawMessages.trim() && targetSpeaker.trim() && !targetSpeakerFound ? (
              <p className="rounded-lg bg-[#fff3ec] px-4 py-3 text-sm font-bold leading-6 text-[#c7654b]">
                “{targetSpeaker}” 이름을 자동 추출 목록에서 찾지 못했어요. 철자를 확인하거나 그대로 진행할 수 있어요.
              </p>
            ) : null}

            <label className="grid gap-2">
              <span className="text-sm font-black text-[#1f3d35]">추가 설명</span>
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
              disabled={isAnalyzingTone || !canAnalyzePersona}
              className="min-h-12 rounded-lg bg-[#c7654b] px-5 py-3 font-black text-white transition hover:bg-[#ad533d] disabled:opacity-40"
            >
              {isAnalyzingTone ? "말투 분석 중..." : "AI 클론 생성하기"}
            </button>
          </form>
        </section>

        <section className="mt-8 grid gap-5 lg:grid-cols-[0.85fr_1.15fr]">
          <article className="rounded-lg border border-[#231f1c]/10 bg-white/82 p-5 shadow-sm">
            <h2 className="text-2xl font-black text-[#1f3d35]">생성한 AI 클론</h2>
            {personaProfiles.length === 0 ? (
              <p className="mt-4 rounded-lg bg-[#fbfaf6] px-4 py-5 text-sm font-semibold leading-6 text-[#5a514b]">
                아직 말투 학습이 끝난 AI 클론이 없어요. 위에 카카오톡 대화를 넣어 첫 클론을 만들어주세요.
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
                        이 클론 선택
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

          <article id="clone-created" className="scroll-mt-20 rounded-lg border border-[#231f1c]/10 bg-[#1f3d35] p-5 text-white shadow-sm">
            <p className="text-sm font-bold text-[#f4b49d]">STEP 4 · CLONE READY</p>
            {selectedPersona ? (
              <>
                <h2 className="mt-2 text-3xl font-black">AI 클론 생성 완료</h2>
                <p className="mt-3 text-sm leading-6 text-[#e7f2eb]">
                  기본 Core와 말투 페르소나가 결합되었습니다. 이제 이 AI 클론과 짧게 대화해볼 수 있어요.
                </p>
                <div className="mt-5 rounded-lg bg-white/12 p-4">
                  <p className="text-sm font-bold text-[#f4b49d]">선택된 AI 클론</p>
                  <h3 className="mt-1 text-2xl font-black">{selectedPersona.name}</h3>
                  <p className="mt-1 text-sm font-semibold text-[#e7f2eb]">{selectedPersona.relationshipLabel}</p>
                  <p className="mt-3 text-sm leading-6 text-[#e7f2eb]">{selectedPersona.sourceSummary}</p>
                </div>
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  <a
                    href="#clone-chat"
                    className="inline-flex min-h-12 items-center justify-center rounded-lg bg-[#c7654b] px-5 py-3 text-center font-black text-white"
                  >
                    AI 클론과 대화하기
                  </a>
                  <a
                    href="#persona-maker"
                    className="inline-flex min-h-12 items-center justify-center rounded-lg border border-white/30 px-5 py-3 text-center font-black text-white"
                  >
                    새 말투 페르소나 만들기
                  </a>
                </div>
              </>
            ) : (
              <>
                <h2 className="mt-2 text-3xl font-black">말투 학습이 필요해요</h2>
                <p className="mt-3 text-sm leading-6 text-[#e7f2eb]">
                  Core 분석은 준비됐지만, AI 클론으로 대화하려면 카카오톡 대화 기반 말투 페르소나가 하나 이상 필요합니다.
                </p>
                <a
                  href="#persona-maker"
                  className="mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-[#c7654b] px-5 py-3 text-center font-black text-white"
                >
                  카카오톡 대화로 말투 학습하기
                </a>
              </>
            )}
          </article>
        </section>

        <section id="clone-chat" className="mt-8 scroll-mt-20 rounded-lg border border-[#231f1c]/10 bg-white/82 p-5 shadow-sm">
          <div className="grid gap-5 lg:grid-cols-[0.9fr_1.1fr]">
            <article>
              <p className="text-sm font-black text-[#c7654b]">STEP 5 · 1:1 CHAT</p>
              <h2 className="mt-2 text-2xl font-black text-[#1f3d35]">AI 클론과 대화해보기</h2>
              <p className="mt-2 text-sm font-semibold leading-6 text-[#5a514b]">
                짧은 상황이나 말을 던져보세요. 선택한 말투 페르소나와 기본 Core를 바탕으로 AI 클론이 반응합니다.
              </p>

              <label className="mt-5 grid gap-2">
                <span className="text-sm font-black text-[#1f3d35]">선택된 AI 클론</span>
                <select
                  value={selectedPersonaId ?? ""}
                  onChange={(event) => handleSelectPersona(event.target.value)}
                  className="min-h-12 rounded-lg border border-[#231f1c]/15 bg-white px-4 text-base font-bold text-[#1f3d35] outline-none"
                >
                  <option value="">먼저 AI 클론을 선택해주세요</option>
                  {personaProfiles.map((persona) => (
                    <option key={persona.id} value={persona.id}>
                      {persona.name} · {persona.relationshipLabel}
                    </option>
                  ))}
                </select>
              </label>

              <label className="mt-4 grid gap-2">
                <span className="text-sm font-black text-[#1f3d35]">메시지</span>
                <textarea
                  value={playgroundInput}
                  onChange={(event) => setPlaygroundInput(event.target.value)}
                  placeholder="예: 오늘 너무 피곤한데 친구가 갑자기 나오라고 하면 뭐라고 할 것 같아?"
                  className="min-h-28 rounded-lg border border-[#231f1c]/15 bg-white px-4 py-3 text-base leading-7 outline-none transition focus:border-[#c7654b]"
                />
              </label>

              {chatError ? <p className="mt-3 text-sm font-black text-[#c7654b]">{chatError}</p> : null}

              <div className="mt-5 grid gap-2 sm:grid-cols-[1fr_auto]">
                <button
                  type="button"
                  onClick={handleGenerateChat}
                  disabled={isGeneratingChat || !selectedPersona || !playgroundInput.trim()}
                  className="min-h-12 rounded-lg bg-[#c7654b] px-5 py-3 font-black text-white transition hover:bg-[#ad533d] disabled:opacity-40"
                >
                  {isGeneratingChat ? "AI 클론 생각 중..." : "보내기"}
                </button>
                <button
                  type="button"
                  onClick={handleClearChat}
                  disabled={!selectedPersona || selectedPersonaHistory.length === 0}
                  className="min-h-12 rounded-lg border border-[#231f1c]/15 bg-white px-5 py-3 font-black text-[#1f3d35] disabled:opacity-40"
                >
                  새 대화
                </button>
              </div>
            </article>

            <article className="rounded-lg bg-[#fbfaf6] p-4">
              {selectedPersona ? (
                <div className="mb-4 rounded-lg bg-white px-4 py-3">
                  <p className="text-sm font-black text-[#c7654b]">{selectedPersona.name}</p>
                  <p className="mt-1 text-xs font-semibold text-[#5a514b]">{selectedPersona.relationshipLabel} 말투로 반응 중</p>
                </div>
              ) : null}

              {selectedPersonaHistory.length === 0 ? (
                <p className="rounded-lg bg-white px-4 py-8 text-center text-sm font-semibold leading-6 text-[#5a514b]">
                  아직 대화가 없어요. 메시지를 보내면 AI 클론의 반응이 여기에 쌓입니다.
                </p>
              ) : (
                <div className="grid max-h-[560px] gap-4 overflow-y-auto pr-1">
                  {selectedPersonaMessages.map((message, index) =>
                    message.role === "user" ? (
                      <div key={`${message.role}-${index}`} className="ml-auto max-w-[88%] rounded-lg bg-[#1f3d35] px-4 py-3 text-white">
                        <p className="text-xs font-bold text-[#f4b49d]">나</p>
                        <p className="mt-1 text-sm font-semibold leading-6">{message.content}</p>
                      </div>
                    ) : (
                      <div key={`${message.role}-${index}`} className="mr-auto max-w-[88%] rounded-lg bg-white px-4 py-3">
                        <p className="text-xs font-bold text-[#c7654b]">AI 클론</p>
                        <p className="mt-1 text-sm font-bold leading-6 text-[#1f3d35]">{message.content}</p>
                        {orderedPersonaHistory[Math.floor(index / 2)] ? (
                          <div className="mt-3 flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => handleFeedbackForResult(orderedPersonaHistory[Math.floor(index / 2)], "like")}
                              className="min-h-9 rounded-lg bg-[#e7f2eb] px-3 py-2 text-xs font-black text-[#1f3d35]"
                            >
                              진짜 나 같음
                            </button>
                            <button
                              type="button"
                              onClick={() => handleFeedbackForResult(orderedPersonaHistory[Math.floor(index / 2)], "dislike")}
                              className="min-h-9 rounded-lg bg-[#fff3ec] px-3 py-2 text-xs font-black text-[#c7654b]"
                            >
                              좀 다름
                            </button>
                          </div>
                        ) : null}
                      </div>
                    ),
                  )}
                </div>
              )}
            </article>
          </div>
        </section>

        <section id="sync-test" className="mt-8 scroll-mt-20 rounded-lg border border-[#231f1c]/10 bg-white/82 p-5 shadow-sm">
          <h2 className="text-2xl font-black text-[#1f3d35]">클론 싱크로율 테스트</h2>
          <p className="mt-2 text-sm font-semibold leading-6 text-[#5a514b]">
            1:1 대화와 별개로, 같은 상황에 대해 내가 쓴 말과 AI 클론 반응을 비교해볼 수 있어요.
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
                <p className="text-sm font-black text-[#c7654b]">AI 클론은 이렇게 말했어요</p>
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
              <h2 className="text-lg font-black text-[#1f3d35]">최근 대화</h2>
              <p className="mt-2 text-sm font-semibold leading-6 text-[#5a514b]">
                {selectedPersonaHistory[0]?.reply ?? "선택한 AI 클론의 기록이 아직 없어요."}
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
          이 서비스는 Q&A 응답과 사용자가 넣은 메시지 예시를 바탕으로 만든 오락형 AI 클론 테스트입니다. 실제 성격을 확정하지 않아요.
        </p>
      </section>
    </main>
  );
}
