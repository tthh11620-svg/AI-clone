"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { cloneQuestions, totalQuestionCount } from "@/data/cloneQuestions";
import {
  countAnswered,
  isAnswerComplete,
  sanitizeAnswers,
} from "@/lib/answerSummary";
import { generateCoreProfileJson, generateCoreThinkingRules, validateQuestionSet } from "@/lib/profileCalculator";
import { clearAnswers, getAnswerState, saveAnswers, saveCoreThinkingRules, saveProfileJson } from "@/lib/storage";
import type { AnswerMap, AnswerOption } from "@/types";

export default function QuestionsPage() {
  const router = useRouter();
  const [answers, setAnswers] = useState<AnswerMap>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [dataWarnings, setDataWarnings] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) {
        return;
      }

      const warnings = validateQuestionSet();
      setDataWarnings(warnings);
      warnings.forEach((warning) => console.warn(`[Q&A data] ${warning}`));

      const savedState = getAnswerState();
      const safeAnswers = sanitizeAnswers(savedState.answers);
      setAnswers(safeAnswers);
      setUpdatedAt(savedState.updatedAt);
      setLoaded(true);

      if (Object.keys(safeAnswers).length !== Object.keys(savedState.answers).length) {
        const nextState = saveAnswers(safeAnswers);
        setUpdatedAt(nextState.updatedAt);
      }
    });

    return () => {
      active = false;
    };
  }, []);

  const question = cloneQuestions[currentIndex];
  const selected = answers[question.id];
  const answeredCount = useMemo(() => countAnswered(answers), [answers]);
  const isComplete = useMemo(() => isAnswerComplete(answers), [answers]);
  const progress = Math.round((answeredCount / totalQuestionCount) * 100);

  function selectAnswer(option: AnswerOption) {
    const nextAnswers = sanitizeAnswers({ ...answers, [question.id]: option });
    const nextState = saveAnswers(nextAnswers);
    setAnswers(nextAnswers);
    setUpdatedAt(nextState.updatedAt);
    setError("");
  }

  function goNext() {
    if (currentIndex < cloneQuestions.length - 1) {
      setCurrentIndex((value) => value + 1);
    }
  }

  function goPrevious() {
    if (currentIndex > 0) {
      setCurrentIndex((value) => value - 1);
    }
  }

  function jumpToFirstMissing() {
    const missingIndex = cloneQuestions.findIndex((item) => !answers[item.id]);
    if (missingIndex >= 0) {
      setCurrentIndex(missingIndex);
    }
  }

  function resetTest() {
    clearAnswers();
    setAnswers({});
    setUpdatedAt(null);
    setCurrentIndex(0);
    setError("");
  }

  function completeTest() {
    if (!isComplete) {
      setError("아직 답하지 않은 문항이 있어요.");
      jumpToFirstMissing();
      return;
    }

    try {
      const profileJson = generateCoreProfileJson(answers);
      const nextState = saveProfileJson(profileJson);
      saveCoreThinkingRules(generateCoreThinkingRules(profileJson));
      setUpdatedAt(nextState.updatedAt);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "결과를 만들 수 없어요.");
      return;
    }

    router.push("/clone/result");
  }

  if (!loaded) {
    return (
      <main className="grid min-h-screen place-items-center px-5 text-[#231f1c]">
        <p className="font-bold text-[#1f3d35]">나의 선택 패턴을 불러오는 중...</p>
      </main>
    );
  }

  if (cloneQuestions.length === 0) {
    return (
      <main className="grid min-h-screen place-items-center px-5 text-[#231f1c]">
        <section className="w-full max-w-md rounded-lg border border-[#231f1c]/10 bg-white/80 p-5 text-center">
          <h1 className="text-2xl font-black text-[#1f3d35]">질문 데이터를 불러올 수 없어요</h1>
          <p className="mt-3 text-sm leading-6 text-[#5a514b]">질문 데이터 파일을 확인해주세요.</p>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen px-5 py-6 text-[#231f1c]">
      <section className="mx-auto grid min-h-[92vh] w-full max-w-3xl place-items-center pt-12 sm:pt-6">
        <section className="w-full rounded-lg border border-[#231f1c]/10 bg-white/84 p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm font-black text-[#c7654b]">CORE TEST</p>
              <h1 className="mt-2 text-3xl font-black leading-tight tracking-normal text-[#1f3d35]">
                24개의 선택으로 나의 기본 Core 만들기
              </h1>
              <p className="mt-3 max-w-xl text-sm font-semibold leading-6 text-[#5a514b]">
                이 테스트는 말투가 아니라, 내가 어떤 기준으로 판단하고 반응하는지 파악하는 단계입니다. 정답은 없으니 실제 나라면 더 가까운 쪽을 골라주세요.
              </p>
            </div>
            <span className="rounded-lg bg-[#e7f2eb] px-3 py-2 text-sm font-black text-[#1f3d35]">
              {currentIndex + 1} / {totalQuestionCount}
            </span>
          </div>

          <div className="mt-5 flex items-center justify-between gap-4">
            <p className="font-mono text-sm font-black text-[#5a514b]">
              답변 저장 {answeredCount}/{totalQuestionCount}
            </p>
            <button
              type="button"
              onClick={resetTest}
              className="min-h-10 rounded-lg border border-[#c7654b]/25 bg-white px-3 py-2 text-sm font-black text-[#c7654b] transition hover:bg-[#fff3ed]"
            >
              다시 시작
            </button>
          </div>
          <div className="mt-3 h-3 overflow-hidden rounded-lg bg-[#efe9df]">
            <div className="h-full bg-[#c7654b] transition-all" style={{ width: `${progress}%` }} />
          </div>

          <h2 className="mt-8 text-3xl font-black leading-tight tracking-normal text-[#1f3d35]">
            {question.question}
          </h2>

          <div className="mt-6 grid gap-3">
            {(["A", "B"] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => selectAnswer(option)}
                className={`min-h-28 rounded-lg border p-5 text-left transition ${
                  selected === option
                    ? "border-[#1f3d35] bg-[#1f3d35] text-white"
                    : "border-[#231f1c]/10 bg-[#fbfaf6] text-[#231f1c] hover:border-[#c7654b]"
                }`}
              >
                <span className="mb-2 block font-mono text-sm font-black">선택 {option}</span>
                <span className="block text-lg font-black leading-7">{question.options[option]}</span>
              </button>
            ))}
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-4">
            <button
              type="button"
              onClick={goPrevious}
              disabled={currentIndex === 0}
              className="min-h-12 rounded-lg border border-[#231f1c]/15 bg-white/75 px-5 py-3 font-black text-[#1f3d35] disabled:opacity-40"
            >
              이전
            </button>
            <button
              type="button"
              onClick={goNext}
              disabled={currentIndex === cloneQuestions.length - 1}
              className="min-h-12 rounded-lg bg-[#1f3d35] px-5 py-3 font-black text-white disabled:opacity-40 sm:col-span-2"
            >
              다음
            </button>
            <button
              type="button"
              onClick={completeTest}
              disabled={!isComplete}
              className="min-h-12 rounded-lg bg-[#c7654b] px-5 py-3 font-black text-white disabled:opacity-40"
            >
              결과 확인하기
            </button>
          </div>

          {!isComplete ? (
            <button
              type="button"
              onClick={jumpToFirstMissing}
              className="mt-4 text-sm font-black text-[#c7654b]"
            >
              아직 답하지 않은 문항으로 이동
            </button>
          ) : null}

          {error ? <p className="mt-4 text-sm font-black text-[#c7654b]">{error}</p> : null}

          {dataWarnings.length > 0 ? (
            <p className="mt-4 rounded-lg bg-[#fff3ed] px-3 py-3 text-xs font-semibold leading-5 text-[#8f3f2f]">
              질문 데이터 구조를 확인해주세요. 개발자 콘솔에 자세한 내용을 남겼어요.
            </p>
          ) : null}

          {updatedAt ? (
            <p className="mt-4 text-xs font-semibold text-[#5a514b]">
              마지막 저장: {new Date(updatedAt).toLocaleString("ko-KR")}
            </p>
          ) : null}
        </section>
      </section>
    </main>
  );
}
