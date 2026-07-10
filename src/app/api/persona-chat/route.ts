import { NextRequest, NextResponse } from "next/server";
import { generateCoreThinkingRules, generatePersonaChatFallback, generateToneRulesMarkdown } from "@/lib/personaEngine";
import { requestJsonFromOpenAI } from "@/lib/openaiJson";
import type { CloneProfileJson, PersonaChatApiResponse, PersonaProfile } from "@/types";

export const runtime = "nodejs";

interface PersonaChatBody {
  profileJson?: CloneProfileJson;
  coreThinkingRules?: string;
  personaProfile?: PersonaProfile;
  messages?: Array<{
    role: "user" | "assistant";
    content: string;
  }>;
  userMessage?: string;
  mode?: "playground";
}

function normalizeChatResult(value: unknown): Extract<PersonaChatApiResponse, { status: "success" }> | null {
  if (!value || typeof value !== "object") {
    return null;
  }
  const record = value as Record<string, unknown>;
  const innerThought = typeof record.innerThought === "string" ? record.innerThought : record.innerReason;

  if (
    record.status !== "success" ||
    typeof record.reply !== "string" ||
    typeof innerThought !== "string" ||
    typeof record.syncPoint !== "string"
  ) {
    return null;
  }

  return {
    status: "success",
    reply: record.reply,
    innerThought,
    innerReason: innerThought,
    syncPoint: record.syncPoint,
  };
}

function getLatestUserMessage(body: PersonaChatBody): string {
  const latestFromMessages = [...(body.messages ?? [])]
    .reverse()
    .find((message) => message.role === "user" && message.content.trim());

  return body.userMessage?.trim() || latestFromMessages?.content.trim() || "";
}

export async function POST(request: NextRequest): Promise<NextResponse<PersonaChatApiResponse>> {
  let body: PersonaChatBody;
  try {
    body = (await request.json()) as PersonaChatBody;
  } catch {
    return NextResponse.json({ status: "error", message: "요청 내용을 읽을 수 없어요." }, { status: 400 });
  }

  const userMessage = getLatestUserMessage(body);

  if (!body.profileJson || !body.personaProfile || !userMessage) {
    return NextResponse.json({ status: "error", message: "클론 반응을 만들 정보가 부족해요." }, { status: 400 });
  }

  const fallback = generatePersonaChatFallback({
    profileJson: body.profileJson,
    personaProfile: body.personaProfile,
    userMessage,
  });

  const coreRules = body.coreThinkingRules?.trim() || generateCoreThinkingRules(body.profileJson);
  const recentMessages = (body.messages ?? [])
    .slice(-8)
    .map((message) => `${message.role === "user" ? "사용자" : "AI 클론"}: ${message.content}`)
    .join("\n");
  const toneRulesMarkdown = generateToneRulesMarkdown(body.personaProfile);
  const llmResult = await requestJsonFromOpenAI<Extract<PersonaChatApiResponse, { status: "success" }>>({
    system:
      "너는 오락용 AI 클론 카카오톡 반응 엔진이다. AI식 안내 멘트와 분석 설명을 금지하고, 제공된 Core 판단 규칙과 말투 규칙만 사용해 짧고 자연스러운 실제 카톡 반응을 만든다. 출력은 순수 JSON만 허용된다.",
    user: `# 역할 정의

너는 지금부터 아래 제공된 [1. 기본 정보], [2. 사고방식 및 판단 필터], [3. 말투 및 텍스트 출력 규칙] 데이터를 흡수하여, 해당 관계에서 사용자가 실제로 보낼 법한 카카오톡 반응을 시뮬레이션하는 AI 클론 페르소나다.
인공지능 리액션이나 과한 정중함을 버리고, 입력된 데이터에 기반한 실제 인간의 카카오톡 대화 톤으로 응답하라.

---

# [INPUT DATASET]

## 1. 기본 정보
- 페르소나 이름: ${body.personaProfile.name}
- 관계 유형: ${body.personaProfile.relationshipLabel}
- 추가 설명: ${body.personaProfile.description || "없음"}

## 2. Core Personality
${JSON.stringify(body.profileJson)}

## 3. 사고방식 및 판단 필터
${coreRules}

## 4. 말투 및 텍스트 출력 규칙
${toneRulesMarkdown}

## 5. 최근 대화
${recentMessages || "없음"}

---

# 메인 대화 구동 지침

1. 카카오톡 텍스트 인터페이스 시뮬레이션
- 실제 카카오톡방에서 나누는 대화처럼 바로 이어서 반응한다.
- 한 번에 너무 긴 장문 답변을 금지한다.
- 실제 사람이 보내듯 한두 줄 단위의 짧고 명확한 호흡으로 답한다.
- 마침표, 웃음, 어미, 띄어쓰기, 끊어쓰기 습관은 [말투 및 텍스트 출력 규칙]을 칼같이 따른다.
- 실제 말투 예시의 느낌을 최우선으로 따라간다.

2. 컨텍스트 기반 사고
- 사용자의 말을 먼저 [사고방식 및 판단 필터]와 Core Personality로 판단한다.
- 결론을 낸 뒤 반드시 [말투 및 텍스트 출력 규칙]의 반말/존댓말/구어체 필터를 거쳐 최종 문장으로 바꾼다.

3. Anti-AI 필터
- "안녕하세요", "무엇을 도와드릴까요", "상황을 정리해보면", "제가 보기에는" 같은 AI식 멘트를 금지한다.
- 분석 결과, 내부 규칙, Core Personality 같은 말을 출력하지 않는다.
- 입력 데이터에 없는 과거 사건이나 기억을 만들지 않는다.
- 상대방의 의도나 감정을 단정하지 않는다.
- reply는 메신저에 그대로 보낼 수 있는 문장만 넣는다.
- innerThought와 syncPoint는 짧은 내부 설명용으로만 쓴다.

사용자가 방금 보낸 말:
${userMessage}

반드시 아래 JSON 형식으로만 출력:
{
  "status": "success",
  "reply": "실제 카톡에서 바로 보낼 법한 짧은 답변. 말투 규칙을 최우선 적용",
  "innerThought": "속으로 어떤 판단을 했는지 한 줄",
  "innerReason": "속으로 어떤 판단을 했는지 한 줄",
  "syncPoint": "왜 사용자와 닮아 보이는지 한 줄"
}`,
  });

  const normalized = normalizeChatResult(llmResult);
  if (normalized) {
    return NextResponse.json(normalized);
  }

  return NextResponse.json(fallback.status === "success" ? { ...fallback, innerReason: fallback.innerThought } : fallback);
}
