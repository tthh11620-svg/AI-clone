"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { cloneQuestions, totalQuestionCount } from "@/data/cloneQuestions";
import {
  buildAxisAnswerSummaries,
  countAnswered,
  isAnswerComplete,
  sanitizeAnswers,
} from "@/lib/answerSummary";
import { generateCoreProfileJson, validateQuestionSet } from "@/lib/profileCalculator";
import { clearAnswers, getAnswerState, saveAnswers, saveProfileJson } from "@/lib/storage";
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
  const axisSummaries = useMemo(() => buildAxisAnswerSummaries(answers), [answers]);
  const currentAxisSummary = useMemo(
    () => axisSummaries.find((axis) => axis.axisId === question.axisId),
    [axisSummaries, question.axisId],
  );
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
      <section className="mx-auto grid min-h-[92vh] w-full max-w-6xl gap-5 pt-12 lg:grid-cols-[0.72fr_1.28fr] lg:items-center lg:pt-0">
        <aside className="rounded-lg border border-[#231f1c]/10 bg-white/78 p-5 shadow-sm">
          <p className="text-sm font-black text-[#c7654b]">BALANCE TEST</p>
          <h1 className="mt-3 text-3xl font-black leading-tight tracking-normal text-[#1f3d35]">
            나의 선택 패턴을 분석하는 중
          </h1>
          <div className="mt-5 flex items-end justify-between gap-4">
            <div>
              <p className="font-mono text-4xl font-black text-[#1f3d35]">
                {answeredCount}/{totalQuestionCount}
              </p>
              <p className="mt-1 text-sm font-semibold text-[#5a514b]">답변 저장됨</p>
            </div>
            <button
              type="button"
              onClick={resetTest}
              className="min-h-10 rounded-lg border border-[#c7654b]/25 bg-white px-3 py-2 text-sm font-black text-[#c7654b] transition hover:bg-[#fff3ed]"
            >
              다시 시작
            </button>
          </div>
          <div className="mt-4 h-3 overflow-hidden rounded-lg bg-[#efe9df]">
            <div className="h-full bg-[#c7654b] transition-all" style={{ width: `${progress}%` }} />
          </div>

          <div className="mt-5 grid gap-2">
            {axisSummaries.map((axis) => (
              <button
                key={axis.axisId}
                type="button"
                onClick={() => {
                  const axisIndex = cloneQuestions.findIndex((item) => item.axisId === axis.axisId);
                  if (axisIndex >= 0) {
                    setCurrentIndex(axisIndex);
                  }
                }}
                className={`rounded-lg border px-3 py-3 text-left transition ${
                  question.axisId === axis.axisId
                    ? "border-[#1f3d35] bg-[#1f3d35] text-white"
                    : "border-[#231f1c]/10 bg-[#fbfaf6] text-[#5a514b] hover:border-[#c7654b]"
                }`}
              >
                <span className="block text-sm font-black">{axis.shortTitle}</span>
                <span className="mt-1 block text-xs font-bold">
                  {axis.answeredCount}/{axis.totalCount} 응답
                </span>
              </button>
            ))}
          </div>

          {dataWarnings.length > 0 ? (
            <div className="mt-4 rounded-lg bg-[#fff3ed] px-3 py-3 text-xs font-semibold leading-5 text-[#8f3f2f]">
              {dataWarnings.map((warning) => (
                <p key={warning}>{warning}</p>
              ))}
            </div>
          ) : null}

          {updatedAt ? (
            <p className="mt-4 text-xs font-semibold text-[#5a514b]">
              마지막 저장: {new Date(updatedAt).toLocaleString("ko-KR")}
            </p>
          ) : null}
        </aside>

        <section className="rounded-lg border border-[#231f1c]/10 bg-white/82 p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-black text-[#c7654b]">{currentAxisSummary?.title ?? "Core Personality"}</p>
              <p className="mt-1 font-mono text-sm font-black text-[#5a514b]">
                {currentIndex + 1} / {totalQuestionCount}
              </p>
            </div>
            <span className="rounded-lg bg-[#e7f2eb] px-3 py-2 text-sm font-black text-[#1f3d35]">
              A/B 선택형
            </span>
          </div>

          <h2 className="mt-5 text-3xl font-black leading-tight tracking-normal text-[#1f3d35]">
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
        </section>
      </section>
    </main>
  );
}
