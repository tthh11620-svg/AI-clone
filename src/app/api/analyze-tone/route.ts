import { NextRequest, NextResponse } from "next/server";
import { createPersonaFromAnalysis, buildToneAnalysisResult, generatePersonaToneAnalysisPrompt } from "@/lib/personaEngine";
import { filterMessagesBySpeaker } from "@/lib/kakaoParser";
import { requestJsonFromOpenAI } from "@/lib/openaiJson";
import type { AnalyzeToneApiResponse, PersonaToneAnalysisResult, PersonaToneRules } from "@/types";

export const runtime = "nodejs";

interface AnalyzeToneBody {
  personaName?: string;
  relationshipLabel?: string;
  rawMessages?: string;
  targetSpeaker?: string;
  userDescription?: string;
}

function hasToneRules(value: unknown): value is PersonaToneRules {
  if (!value || typeof value !== "object") {
    return false;
  }
  const record = value as Record<string, unknown>;
  return typeof record.formality === "string" && Array.isArray(record.commonWords) && Array.isArray(record.exampleReplies);
}

function hasAnalysis(value: unknown): value is PersonaToneAnalysisResult {
  if (!value || typeof value !== "object") {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record.personaName === "string" &&
    typeof record.relationshipLabel === "string" &&
    typeof record.sourceSummary === "string" &&
    hasToneRules(record.toneRules)
  );
}

export async function POST(request: NextRequest): Promise<NextResponse<AnalyzeToneApiResponse>> {
  let body: AnalyzeToneBody;
  try {
    body = (await request.json()) as AnalyzeToneBody;
  } catch {
    return NextResponse.json({ status: "error", message: "요청 내용을 읽을 수 없어요." }, { status: 400 });
  }

  const personaName = body.personaName?.trim() ?? "";
  const relationshipLabel = body.relationshipLabel?.trim() ?? "";
  const rawMessages = body.rawMessages?.trim() ?? "";
  const targetSpeaker = body.targetSpeaker?.trim() ?? "";
  const userDescription = body.userDescription?.trim() ?? "";

  if (!personaName || !relationshipLabel || !rawMessages || !targetSpeaker) {
    return NextResponse.json({ status: "error", message: "페르소나 이름, 관계, 대화 내용, 분석 대상 이름이 필요해요." }, { status: 400 });
  }

  const targetMessages = filterMessagesBySpeaker(rawMessages, targetSpeaker);
  const fallbackAnalysis = buildToneAnalysisResult({
    personaName,
    relationshipLabel,
    rawMessages,
    targetSpeaker,
    userDescription,
  });
  const prompt = generatePersonaToneAnalysisPrompt({
    personaName,
    relationshipLabel,
    rawMessages: targetMessages.length > 0 ? targetMessages.join("\n") : rawMessages,
    targetSpeaker,
    userDescription,
  });

  const llmAnalysis = await requestJsonFromOpenAI<PersonaToneAnalysisResult>({
    system:
      "너는 특정 화자의 카카오톡 메시지만 분석해 실제 카톡 말투 규칙을 JSON으로 만드는 분석 엔진이다. 원문에 없는 표현은 추측하지 말고, 예시 문장은 반드시 원문 그대로 발췌한다. 출력은 JSON.parse 가능한 순수 JSON만 허용된다.",
    user: prompt,
  });
  const analysis = hasAnalysis(llmAnalysis) ? llmAnalysis : fallbackAnalysis;
  const personaProfile = createPersonaFromAnalysis(
    {
      personaName,
      relationshipLabel,
      rawMessages,
      targetSpeaker,
      userDescription,
    },
    analysis,
  );
  const warnings = [
    ...(analysis.warnings ?? []),
    ...(targetMessages.length === 0 ? [`"${targetSpeaker}" 이름의 메시지를 자동으로 찾지 못해 전체 입력을 참고했어요.`] : []),
  ];

  return NextResponse.json({
    status: "success",
    personaProfile,
    warnings,
  });
}
