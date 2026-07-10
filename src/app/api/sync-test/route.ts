import { NextRequest, NextResponse } from "next/server";
import { generateCoreThinkingRules, generateSyncTestFallback } from "@/lib/personaEngine";
import { requestJsonFromOpenAI } from "@/lib/openaiJson";
import type { CloneProfileJson, PersonaProfile, SyncTestApiResponse } from "@/types";

export const runtime = "nodejs";

interface SyncTestBody {
  profileJson?: CloneProfileJson;
  personaProfile?: PersonaProfile;
  situation?: string;
  userAnswer?: string;
}

function clampScore(value: number): number {
  return Math.min(100, Math.max(0, Math.round(value)));
}

function hasSyncResult(value: unknown): value is Extract<SyncTestApiResponse, { status: "success" }> {
  if (!value || typeof value !== "object") {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    record.status === "success" &&
    typeof record.cloneAnswer === "string" &&
    typeof record.syncScore === "number" &&
    typeof record.verdict === "string" &&
    Array.isArray(record.comparisonPoints) &&
    typeof record.funnyComment === "string"
  );
}

export async function POST(request: NextRequest): Promise<NextResponse<SyncTestApiResponse>> {
  let body: SyncTestBody;
  try {
    body = (await request.json()) as SyncTestBody;
  } catch {
    return NextResponse.json({ status: "error", message: "요청 내용을 읽을 수 없어요." }, { status: 400 });
  }

  if (!body.profileJson || !body.personaProfile || !body.situation?.trim() || !body.userAnswer?.trim()) {
    return NextResponse.json({ status: "error", message: "싱크로율을 비교할 정보가 부족해요." }, { status: 400 });
  }

  const fallback = generateSyncTestFallback({
    profileJson: body.profileJson,
    personaProfile: body.personaProfile,
    situation: body.situation,
    userAnswer: body.userAnswer,
  });
  const coreRules = generateCoreThinkingRules(body.profileJson);
  const llmResult = await requestJsonFromOpenAI<Extract<SyncTestApiResponse, { status: "success" }>>({
    system:
      "너는 오락용 AI 클론 싱크로율 비교 엔진이다. 사용자의 실제 답변과 AI 클론 답변을 비교해 재미있는 점수와 짧은 판정을 만든다. 출력은 순수 JSON만 허용된다.",
    user: `Core Personality:
${JSON.stringify(body.profileJson)}

Core Thinking Rules:
${JSON.stringify(coreRules)}

Persona Profile:
${JSON.stringify(body.personaProfile)}

상황:
${body.situation}

사용자가 실제로 쓸 답:
${body.userAnswer}

반드시 아래 JSON 형식으로만 출력:
{
  "status": "success",
  "cloneAnswer": "AI 클론이 같은 상황에서 할 법한 짧은 반응",
  "syncScore": 0,
  "verdict": "본인 아니냐고 | 거의 본인 등판 | 꽤 닮았는데 살짝 순화됨 | 말투는 비슷한데 결이 다름 | 이건 다른 세계의 너",
  "comparisonPoints": ["비교 포인트 1", "비교 포인트 2", "비교 포인트 3"],
  "funnyComment": "짧은 재미 코멘트"
}`,
  });

  if (hasSyncResult(llmResult)) {
    return NextResponse.json({
      ...llmResult,
      syncScore: clampScore(llmResult.syncScore),
      comparisonPoints: llmResult.comparisonPoints.slice(0, 3).map(String),
    });
  }

  return NextResponse.json(fallback);
}

