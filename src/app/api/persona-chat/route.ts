import { NextRequest, NextResponse } from "next/server";
import { generateCoreThinkingRules, generatePersonaChatFallback } from "@/lib/personaEngine";
import { requestJsonFromOpenAI } from "@/lib/openaiJson";
import type { CloneProfileJson, PersonaChatApiResponse, PersonaProfile } from "@/types";

export const runtime = "nodejs";

interface PersonaChatBody {
  profileJson?: CloneProfileJson;
  personaProfile?: PersonaProfile;
  userMessage?: string;
  mode?: "playground";
}

function hasChatResult(value: unknown): value is Extract<PersonaChatApiResponse, { status: "success" }> {
  if (!value || typeof value !== "object") {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    record.status === "success" &&
    typeof record.reply === "string" &&
    typeof record.innerThought === "string" &&
    typeof record.syncPoint === "string"
  );
}

export async function POST(request: NextRequest): Promise<NextResponse<PersonaChatApiResponse>> {
  let body: PersonaChatBody;
  try {
    body = (await request.json()) as PersonaChatBody;
  } catch {
    return NextResponse.json({ status: "error", message: "요청 내용을 읽을 수 없어요." }, { status: 400 });
  }

  if (!body.profileJson || !body.personaProfile || !body.userMessage?.trim()) {
    return NextResponse.json({ status: "error", message: "클론 반응을 만들 정보가 부족해요." }, { status: 400 });
  }

  const fallback = generatePersonaChatFallback({
    profileJson: body.profileJson,
    personaProfile: body.personaProfile,
    userMessage: body.userMessage,
  });

  const coreRules = generateCoreThinkingRules(body.profileJson);
  const llmResult = await requestJsonFromOpenAI<Extract<PersonaChatApiResponse, { status: "success" }>>({
    system:
      "너는 오락용 AI 클론 반응 엔진이다. 실제 사람인 척하지 말고 제공된 Core Personality와 Persona Profile을 참고해 짧고 자연스러운 반응을 만든다. 출력은 순수 JSON만 허용된다.",
    user: `Core Personality:
${JSON.stringify(body.profileJson)}

Core Thinking Rules:
${JSON.stringify(coreRules)}

Persona Profile:
${JSON.stringify(body.personaProfile)}

사용자가 던진 상황:
${body.userMessage}

반드시 아래 JSON 형식으로만 출력:
{
  "status": "success",
  "reply": "실제 메신저에서 보낼 법한 짧은 클론 반응",
  "innerThought": "속으로 어떤 판단을 했는지 한 줄",
  "syncPoint": "왜 사용자와 닮아 보이는지 한 줄"
}`,
  });

  return NextResponse.json(hasChatResult(llmResult) ? llmResult : fallback);
}

