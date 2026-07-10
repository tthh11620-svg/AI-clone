import { cloneAxes, cloneQuestions } from "@/data/cloneQuestions";
import type { AnswerMap, AnswerOption, AxisAnswerSummary } from "@/types";

const validQuestionIds = new Set(cloneQuestions.map((question) => question.id));

export function sanitizeAnswers(answers: AnswerMap): AnswerMap {
  return Object.entries(answers).reduce<AnswerMap>((accumulator, [questionId, answer]) => {
    if (validQuestionIds.has(questionId) && (answer === "A" || answer === "B")) {
      accumulator[questionId] = answer;
    }

    return accumulator;
  }, {});
}

export function isAnswerComplete(answers: AnswerMap): boolean {
  return cloneQuestions.every((question) => Boolean(answers[question.id]));
}

export function countAnswered(answers: AnswerMap): number {
  return cloneQuestions.filter((question) => Boolean(answers[question.id])).length;
}

export function buildAxisAnswerSummaries(answers: AnswerMap): AxisAnswerSummary[] {
  return cloneAxes.map((axis) => {
    const axisQuestions = cloneQuestions.filter((question) => question.axisId === axis.axisId);
    const axisAnswers = axisQuestions
      .map((question) => answers[question.id])
      .filter((answer): answer is AnswerOption => answer === "A" || answer === "B");
    const bCount = axisAnswers.filter((answer) => answer === "B").length;
    const aCount = axisAnswers.length - bCount;

    return {
      ...axis,
      totalCount: axisQuestions.length,
      answeredCount: axisAnswers.length,
      aCount,
      bCount,
      highPoleRatio: axisAnswers.length > 0 ? Math.round((bCount / axisAnswers.length) * 100) : 0,
    };
  });
}
