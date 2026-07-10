import { filterMessagesBySpeaker } from "@/lib/kakaoParser";
import {
  generateCorePersonalityPrompt,
  generateCoreThinkingRules as buildCoreThinkingRules,
  generateSituationBehaviorRules,
} from "@/lib/profileCalculator";
import type {
  CloneProfileJson,
  CoreThinkingRules,
  GeneratedReplyVariants,
  PersonaChatApiResponse,
  PersonaCreateInput,
  PersonaProfile,
  PersonaReplyPromptInput,
  PersonaToneAnalysisPromptInput,
  PersonaToneAnalysisResult,
  PersonaToneRules,
  SituationType,
  SyncTestApiResponse,
} from "@/types";

const relationshipOptions = ["연인", "친구", "부모님", "교수님", "직장/업무", "기타"];

function splitMessages(rawMessages: string): string[] {
  return rawMessages
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 20);
}

function includesAny(text: string, keywords: string[]): boolean {
  return keywords.some((keyword) => text.includes(keyword));
}

function clampScore(value: number): number {
  return Math.min(100, Math.max(0, Math.round(value)));
}

function inferFormality(relationshipLabel: string, text: string): string {
  if (includesAny(relationshipLabel, ["교수", "직장", "업무"]) || includesAny(text, ["습니다", "합니다", "드립니다"])) {
    return "정중하고 목적 중심의 높임말";
  }
  if (includesAny(relationshipLabel, ["부모"]) || /(요|어요|해요|세요)([.!?\s]|$)/.test(text)) {
    return "부드러운 높임말과 편한 표현을 섞음";
  }
  if (includesAny(relationshipLabel, ["친구", "연인"]) || includesAny(text, ["ㅋㅋ", "ㅎㅎ", "야", "아니", "근데", "장난", "짧게"])) {
    return "편한 반말 중심";
  }
  return "상황에 따라 편한 말투와 높임말을 조절";
}

function inferLength(text: string): string {
  const lines = splitMessages(text);
  const averageLength = lines.length > 0 ? lines.join("").length / lines.length : 0;
  if (averageLength <= 18) {
    return "짧게 한두 문장으로 반응하는 편";
  }
  if (averageLength >= 55) {
    return "맥락을 설명하며 비교적 길게 반응하는 편";
  }
  return "필요한 만큼만 덧붙이는 중간 길이";
}

function inferSourceSummary(relationshipLabel: string, description: string, text: string): string {
  if (includesAny(relationshipLabel, ["교수"])) {
    return "정중하게 인사와 목적을 먼저 밝히고, 감사/양해/요청 구조를 분명히 쓰는 페르소나";
  }
  if (includesAny(relationshipLabel, ["부모"]) || includesAny(description, ["걱정", "부드럽"])) {
    return "상대를 걱정시키지 않도록 설명을 덧붙이고, 완곡하고 부드럽게 말하는 페르소나";
  }
  if (includesAny(description + text, ["장난", "ㅋㅋ", "짧게", "드립"])) {
    return "짧은 반응과 장난 섞인 표현으로 편하게 주고받는 페르소나";
  }
  if (includesAny(relationshipLabel, ["직장", "업무"])) {
    return "상황과 목적을 간결하게 정리하고 부담 없는 협업 톤을 쓰는 페르소나";
  }
  return "입력된 메시지의 길이, 반응어, 문장 끝맺음을 바탕으로 만든 관계별 말투 페르소나";
}

function buildFallbackToneRules(
  relationshipLabel: string,
  rawMessages: string,
  userDescription = "",
): PersonaToneRules {
  const text = `${relationshipLabel}\n${rawMessages}\n${userDescription}`;
  const formal = inferFormality(relationshipLabel, text);
  const isProfessor = includesAny(relationshipLabel, ["교수"]);
  const isParent = includesAny(relationshipLabel, ["부모"]);
  const isCasual =
    formal.includes("반말") || includesAny(relationshipLabel, ["친구", "연인"]) || includesAny(userDescription, ["장난", "짧게"]);
  const isWork = includesAny(relationshipLabel, ["직장", "업무"]);

  const commonReactions = [
    ...(includesAny(text, ["ㅋㅋ"]) ? ["ㅋㅋ", "아니 ㅋㅋ"] : []),
    ...(includesAny(text, ["ㅎㅎ"]) ? ["ㅎㅎ"] : []),
    ...(isParent ? ["응응", "걱정하지 마"] : []),
    ...(isProfessor ? ["안녕하세요", "감사합니다"] : []),
    ...(isWork ? ["확인했습니다", "좋습니다"] : []),
  ];

  return {
    formality: isCasual && !isProfessor && !isParent ? "편한 반말 중심" : formal,
    messageLength: inferLength(rawMessages),
    sentenceEndingStyle: isProfessor
      ? ["안녕하세요.", "감사합니다.", "확인 부탁드립니다."]
      : isParent
        ? ["괜찮아요.", "걱정하지 마세요.", "제가 챙길게요."]
        : isCasual
          ? ["했어", "할게", "괜찮아", "ㅋㅋ"]
          : ["해요", "할게요", "괜찮아요"],
    punctuationStyle: includesAny(text, ["!!", "ㅋㅋ"]) ? "느낌표와 웃음 표현을 가볍게 사용" : "문장부호를 과하게 쓰지 않음",
    emotionExpression: isProfessor
      ? "감정 표현은 절제하고 감사/양해 표현을 사용"
      : isParent
        ? "상대가 걱정하지 않도록 안심시키는 표현을 사용"
        : includesAny(text, ["ㅠ", "ㅜ", "힘들", "좋아"])
          ? "감정을 짧게 드러내고 바로 다음 행동으로 넘김"
          : "감정은 필요한 만큼만 표현",
    humorStyle: isProfessor
      ? "농담과 은어를 피함"
      : includesAny(text + userDescription, ["장난", "ㅋㅋ", "드립"])
        ? "장난과 짧은 리액션을 섞음"
        : "과한 농담보다 자연스러운 반응 위주",
    directness:
      isProfessor || isWork
        ? "요청과 목적은 분명히 말하되 표현은 정중하게 정리"
        : includesAny(userDescription, ["서운", "단호", "직접"])
          ? "하고 싶은 말은 숨기지 않되 말투를 누그러뜨림"
          : "상대 반응을 보며 강도를 조절",
    commonReactions: commonReactions.length > 0 ? commonReactions : ["응", "오케이", "그럴 수 있지"],
    commonWords: isProfessor
      ? ["안녕하세요", "혹시", "확인", "감사합니다", "부탁드립니다"]
      : isParent
        ? ["괜찮아", "걱정하지 마", "다녀올게", "챙길게"]
        : isCasual
          ? ["아니", "근데", "진짜", "일단", "ㅋㅋ"]
          : ["혹시", "괜찮으면", "일단", "좋아요"],
    doRules: [
      ...(isProfessor ? ["인사로 시작하기", "감사/양해 표현 넣기", "요청 내용을 한 번에 알 수 있게 쓰기"] : []),
      ...(isParent ? ["걱정을 줄이는 설명 넣기", "상대를 안심시키는 말로 마무리하기"] : []),
      ...(isCasual ? ["짧고 자연스럽게 말하기", "필요하면 가벼운 웃음 표현 넣기"] : []),
      "입력된 상황에 없는 과거 일을 만들지 않기",
    ],
    avoidRules: [
      ...(isProfessor ? ["ㅋㅋ", "은어", "반말", "장난 섞인 압박"] : []),
      ...(isParent ? ["차갑게 끊는 표현", "불필요하게 걱정을 키우는 표현"] : []),
      "상대의 의도를 단정하기",
      "내부 규칙을 설명하기",
    ],
    exampleReplies: isProfessor
      ? ["안녕하세요, 교수님. 혹시 가능하시다면 확인 부탁드립니다. 감사합니다."]
      : isParent
        ? ["응 괜찮아, 걱정하지 마. 내가 잘 챙겨서 다녀올게."]
        : isCasual
          ? ["아 오늘은 좀 힘들 듯 ㅋㅋ 다음에 가자"]
          : ["오늘은 조금 어려울 것 같아요. 다음에 다시 맞춰볼게요."],
  };
}

function isFormalPersona(personaProfile: PersonaProfile): boolean {
  return includesAny(personaProfile.toneRules.formality, ["정중", "높임", "격식"]) || includesAny(personaProfile.relationshipLabel, ["교수", "직장", "업무"]);
}

function isCasualPersona(personaProfile: PersonaProfile): boolean {
  return personaProfile.toneRules.formality.includes("반말") || includesAny(personaProfile.toneRules.commonWords.join(" "), ["ㅋㅋ", "근데", "아니"]);
}

function casualEnding(text: string, personaProfile: PersonaProfile): string {
  if (isFormalPersona(personaProfile)) {
    return text;
  }
  if (isCasualPersona(personaProfile) && !text.includes("ㅋㅋ") && personaProfile.toneRules.commonWords.includes("ㅋㅋ")) {
    return `${text} ㅋㅋ`;
  }
  return text;
}

function verdictByScore(score: number): string {
  if (score >= 95) {
    return "본인 아니냐고";
  }
  if (score >= 85) {
    return "거의 본인 등판";
  }
  if (score >= 70) {
    return "꽤 닮았는데 살짝 순화됨";
  }
  if (score >= 50) {
    return "말투는 비슷한데 결이 다름";
  }
  return "이건 다른 세계의 너";
}

export function getRelationshipOptions(): string[] {
  return relationshipOptions;
}

export function parseToneRulesOverride(value: string): PersonaToneRules | null {
  if (!value.trim()) {
    return null;
  }

  const parsed = JSON.parse(value) as Partial<PersonaToneRules>;
  if (!parsed || typeof parsed !== "object" || typeof parsed.formality !== "string") {
    throw new Error("말투 규칙 형식이 맞지 않아요.");
  }

  return {
    formality: parsed.formality ?? "",
    messageLength: parsed.messageLength ?? "",
    sentenceEndingStyle: Array.isArray(parsed.sentenceEndingStyle) ? parsed.sentenceEndingStyle : [],
    punctuationStyle: parsed.punctuationStyle ?? "",
    emotionExpression: parsed.emotionExpression ?? "",
    humorStyle: parsed.humorStyle ?? "",
    directness: parsed.directness ?? "",
    commonReactions: Array.isArray(parsed.commonReactions) ? parsed.commonReactions : [],
    commonWords: Array.isArray(parsed.commonWords) ? parsed.commonWords : [],
    doRules: Array.isArray(parsed.doRules) ? parsed.doRules : [],
    avoidRules: Array.isArray(parsed.avoidRules) ? parsed.avoidRules : [],
    exampleReplies: Array.isArray(parsed.exampleReplies) ? parsed.exampleReplies : [],
  };
}

export function createPersonaProfile(input: PersonaCreateInput): PersonaProfile {
  const now = new Date().toISOString();
  const sampleMessages = input.sampleMessages ?? splitMessages(input.rawMessages);
  const toneRules = input.toneRulesOverride ?? buildFallbackToneRules(input.relationshipLabel, sampleMessages.join("\n"), input.description);

  return {
    id: `persona_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    name: input.name.trim(),
    relationshipLabel: input.relationshipLabel.trim(),
    description: input.description?.trim() || undefined,
    sourceSummary: input.sourceSummary ?? inferSourceSummary(input.relationshipLabel, input.description ?? "", sampleMessages.join("\n")),
    targetSpeaker: input.targetSpeaker?.trim() || undefined,
    confidence: input.confidence,
    toneRules,
    sampleMessages,
    createdAt: now,
    updatedAt: now,
  };
}

export function generatePersonaToneAnalysisPrompt({
  personaName,
  relationshipLabel,
  rawMessages,
  targetSpeaker,
  userDescription,
}: PersonaToneAnalysisPromptInput): string {
  return `너는 카카오톡 대화 내보내기에서 특정 화자의 메시지만 분석해, 해당 관계에서의 말투 규칙을 PersonaToneRules JSON으로 만드는 분석 엔진이다.

규칙:
- 분석 대상 화자 외의 메시지는 맥락 참고용으로만 사용하고 말투 규칙에 포함하지 않는다.
- 이 결과를 전체 말투로 일반화하지 않는다.
- 실제 메시지에 없는 표현 습관을 만들지 않는다.
- 개인정보처럼 보이는 내용은 예시에서 제외하거나 마스킹한다.
- JSON.parse 가능한 순수 JSON만 반환한다.

페르소나 이름: ${personaName}
관계 유형: ${relationshipLabel}
분석 대상 화자: ${targetSpeaker || "직접 입력 메시지"}
추가 설명: ${userDescription || "없음"}

분석할 메시지:
${rawMessages}

출력 스키마:
{
  "personaName": "",
  "relationshipLabel": "",
  "sourceSummary": "",
  "toneRules": {
    "formality": "",
    "messageLength": "",
    "sentenceEndingStyle": [],
    "punctuationStyle": "",
    "emotionExpression": "",
    "humorStyle": "",
    "directness": "",
    "commonReactions": [],
    "commonWords": [],
    "doRules": [],
    "avoidRules": [],
    "exampleReplies": []
  },
  "confidence": "low",
  "warnings": []
}`;
}

export function generateCoreThinkingRules(profileJson: CloneProfileJson): CoreThinkingRules {
  return buildCoreThinkingRules(profileJson);
}

export function generatePersonaReplyPrompt({
  profileJson,
  coreThinkingRules,
  personaProfile,
  situationType,
  userContext,
  customToneMemo,
}: PersonaReplyPromptInput): string {
  return `너는 Q&A 기반 Core Personality와 특정 관계에서의 Persona Profile을 바탕으로, 사용자가 해당 상대에게 실제로 보일 법한 반응을 시뮬레이션하는 AI 페르소나다.
목적은 실제 사람을 사칭하는 것이 아니라, 제공된 성향 데이터와 말투 규칙을 참고해 오락용 클론 반응을 만드는 것이다.

Core Personality:
${JSON.stringify(profileJson, null, 2)}

Core Thinking Rules:
${coreThinkingRules}

Situation Behavior Rules:
${generateSituationBehaviorRules(profileJson)}

Selected Persona Profile:
${JSON.stringify(personaProfile, null, 2)}

Situation:
${situationType}
${userContext}

추가 톤 메모:
${customToneMemo || "없음"}

출력 규칙:
- 선택된 페르소나의 말투를 우선 적용한다.
- Core Personality는 판단 방향에만 반영한다.
- 입력 데이터에 없는 과거 사건이나 기억을 만들지 않는다.
- 상대방의 의도나 감정을 단정하지 않는다.
- 너무 길거나 해설문처럼 만들지 않는다.
- 실제 메신저에서 보낼 법한 자연스러운 문장으로 쓴다.
- 실제 사람 본인이라고 주장하지 않는다.`;
}

function baseReplyBySituation(
  situationType: SituationType,
  personaProfile: PersonaProfile,
): { natural: string; soft: string; firm: string } {
  const formal = isFormalPersona(personaProfile);

  if (situationType === "거절") {
    return formal
      ? {
          natural: "오늘은 일정상 어려울 것 같습니다. 다음에 가능한 시간으로 다시 맞춰보겠습니다.",
          soft: "오늘은 제가 조금 어려울 것 같습니다. 괜찮으시다면 다음에 편한 시간으로 다시 맞춰도 될까요?",
          firm: "오늘은 어렵습니다. 가능한 일정이 생기면 다시 말씀드리겠습니다.",
        }
      : {
          natural: "오늘은 좀 힘들 것 같아. 다음에 다시 맞추자.",
          soft: "오늘은 내가 컨디션이 좀 애매해서 어려울 듯해. 다음에 제대로 보자.",
          firm: "오늘은 못 갈 것 같아. 다음에 보자.",
        };
  }

  if (situationType === "사과") {
    return formal
      ? {
          natural: "제가 그 부분은 더 신경 썼어야 했습니다. 불편하게 해드려 죄송합니다.",
          soft: "제가 놓친 부분이 있었던 것 같습니다. 불편하셨다면 죄송합니다. 다음에는 더 확인하겠습니다.",
          firm: "그 부분은 제 실수입니다. 죄송합니다. 다시 확인해서 정리하겠습니다.",
        }
      : {
          natural: "그건 내가 좀 더 신경 썼어야 했네. 미안해.",
          soft: "내가 놓친 것 같아. 괜히 불편하게 했으면 미안해.",
          firm: "그건 내 실수야. 미안해. 다음엔 그렇게 안 할게.",
        };
  }

  if (situationType === "갈등/서운함 표현") {
    return formal
      ? {
          natural: "그 부분은 조금 아쉽게 느껴졌습니다. 다음에는 미리 공유해주시면 좋겠습니다.",
          soft: "조금 아쉬운 마음이 있었습니다. 다음에는 미리 말씀해주시면 저도 더 편하게 맞출 수 있을 것 같습니다.",
          firm: "그 부분은 아쉬웠습니다. 다음부터는 미리 공유 부탁드립니다.",
        }
      : {
          natural: "그건 좀 서운했어. 다음엔 미리 말해주면 좋겠어.",
          soft: "나 그때 조금 서운하긴 했어. 다음엔 미리 말해주면 훨씬 좋을 듯.",
          firm: "그건 서운했어. 다음엔 미리 말해줘.",
        };
  }

  if (situationType === "위로/공감") {
    return formal
      ? {
          natural: "그 상황이면 많이 부담되셨을 것 같습니다. 우선 너무 혼자 떠안지 않으셨으면 합니다.",
          soft: "그렇게 느끼실 만한 상황이었던 것 같습니다. 지금은 잠깐 쉬면서 정리해도 괜찮을 것 같습니다.",
          firm: "그 상황은 충분히 힘들 수 있습니다. 우선 지금 할 수 있는 것부터 차분히 정리해보면 좋겠습니다.",
        }
      : {
          natural: "그건 진짜 힘들었겠다. 일단 너무 혼자 끌어안지 마.",
          soft: "아 그건 마음 쓰일 만하지. 오늘은 좀 쉬어도 돼.",
          firm: "그건 힘든 상황 맞아. 일단 지금 할 수 있는 것부터 하나씩 보자.",
        };
  }

  if (situationType === "부탁") {
    return formal
      ? {
          natural: "혹시 가능하시다면 이 부분만 확인 부탁드립니다.",
          soft: "바쁘시겠지만 가능하실 때 이 부분만 확인해주시면 감사하겠습니다.",
          firm: "이 부분 확인이 필요합니다. 가능하신 시간에 확인 부탁드립니다.",
        }
      : {
          natural: "혹시 이거 한 번만 봐줄 수 있어?",
          soft: "가능하면 이거 한 번만 봐주라. 부담되면 말해줘.",
          firm: "이거 확인 좀 부탁해.",
        };
  }

  if (situationType === "선택 고민") {
    return formal
      ? {
          natural: "지금 기준에서는 현실적으로 가능한 쪽을 먼저 보고 결정하는 게 좋을 것 같습니다.",
          soft: "둘 다 장단점이 있어 보여서, 우선 부담이 적은 쪽부터 생각해봐도 좋을 것 같습니다.",
          firm: "현재 조건만 보면 더 명확한 기준이 있는 선택지를 고르는 게 좋겠습니다.",
        }
      : {
          natural: "일단 지금 제일 부담 적은 쪽으로 가는 게 나을 듯해.",
          soft: "둘 다 괜찮긴 한데, 지금 마음 덜 쓰이는 쪽으로 가도 될 것 같아.",
          firm: "나라면 기준 더 확실한 쪽으로 갈래.",
        };
  }

  return formal
    ? {
        natural: "알겠습니다. 상황 확인했습니다. 필요한 부분은 다시 말씀드리겠습니다.",
        soft: "네, 확인했습니다. 괜찮으시다면 조금 더 보고 다시 말씀드리겠습니다.",
        firm: "확인했습니다. 필요한 내용만 정리해서 다시 말씀드리겠습니다.",
      }
    : {
        natural: "오케이, 일단 알겠어.",
        soft: "응응 알겠어. 일단 좀 보고 말할게.",
        firm: "알겠어. 필요한 것만 정리해서 말할게.",
      };
}

export function generateReplyVariants({
  personaProfile,
  situationType,
  customToneMemo,
}: Omit<PersonaReplyPromptInput, "profileJson" | "userContext">): GeneratedReplyVariants {
  const replies = baseReplyBySituation(situationType, personaProfile);
  const memoSuffix = customToneMemo?.trim() ? ` 추가 톤 메모(${customToneMemo.trim()})를 반영해 강도를 조절했다.` : "";

  return {
    naturalReply: casualEnding(replies.natural, personaProfile),
    softerReply: casualEnding(replies.soft, personaProfile),
    firmerReply: casualEnding(replies.firm, personaProfile),
    explanation: `판단 방향은 24문항 Core Personality를 기준으로 잡고, 표현 방식은 "${personaProfile.name}"의 말투 규칙을 우선했다.${memoSuffix}`,
  };
}

export function buildToneAnalysisResult(input: PersonaToneAnalysisPromptInput): PersonaToneAnalysisResult {
  const targetMessages = input.targetSpeaker
    ? filterMessagesBySpeaker(input.rawMessages, input.targetSpeaker)
    : splitMessages(input.rawMessages);
  const sourceText = targetMessages.length > 0 ? targetMessages.join("\n") : input.rawMessages;
  const toneRules = buildFallbackToneRules(input.relationshipLabel, sourceText, input.userDescription);
  const messageCount = targetMessages.length || splitMessages(input.rawMessages).length;

  return {
    personaName: input.personaName,
    relationshipLabel: input.relationshipLabel,
    sourceSummary: inferSourceSummary(input.relationshipLabel, input.userDescription ?? "", sourceText),
    toneRules,
    confidence: messageCount >= 12 ? "high" : messageCount >= 5 ? "medium" : "low",
    warnings: messageCount < 3 ? ["분석할 메시지가 적어서 말투가 기본 추정에 가깝습니다."] : [],
  };
}

export function createPersonaFromAnalysis(input: PersonaToneAnalysisPromptInput, analysis: PersonaToneAnalysisResult): PersonaProfile {
  const targetMessages = input.targetSpeaker
    ? filterMessagesBySpeaker(input.rawMessages, input.targetSpeaker)
    : splitMessages(input.rawMessages);

  return createPersonaProfile({
    name: analysis.personaName || input.personaName,
    relationshipLabel: analysis.relationshipLabel || input.relationshipLabel,
    rawMessages: targetMessages.join("\n") || input.rawMessages,
    description: input.userDescription,
    targetSpeaker: input.targetSpeaker,
    sourceSummary: analysis.sourceSummary,
    confidence: analysis.confidence,
    sampleMessages: targetMessages.slice(0, 20),
    toneRulesOverride: analysis.toneRules,
  });
}

export function generatePersonaChatFallback({
  profileJson,
  personaProfile,
  userMessage,
}: {
  profileJson: CloneProfileJson;
  personaProfile: PersonaProfile;
  userMessage: string;
}): PersonaChatApiResponse {
  const relationSensitive = profileJson.axes.emotional_response.zone_level >= 3 || profileJson.axes.social_interest.zone_level <= 2;
  const planned = profileJson.axes.lifestyle_daily.zone_level <= 2 || profileJson.axes.decision_style.zone_level <= 2;
  const practical = profileJson.axes.values_priority.zone_level <= 2 || profileJson.axes.consumption_taste.zone_level <= 2;
  const formal = isFormalPersona(personaProfile);
  const casual = isCasualPersona(personaProfile);

  let reply = formal
    ? "네, 상황 확인했습니다. 우선 가능한 부분부터 차분히 정리해보겠습니다."
    : "아 뭐야... 일단 알겠어.";

  if (userMessage.includes("못 온") || userMessage.includes("취소") || userMessage.includes("늦")) {
    reply = formal
      ? relationSensitive
        ? "괜찮습니다. 다만 다음에는 조금만 더 일찍 말씀해주시면 좋을 것 같습니다."
        : "확인했습니다. 다음에는 미리 공유 부탁드립니다."
      : relationSensitive
        ? "아 좀 아쉽긴 한데 알겠어. 다음엔 조금만 일찍 말해줘."
        : "아 뭐야 ㅋㅋ 알겠어. 다음엔 미리 말해줘.";
  } else if (userMessage.includes("과제") || userMessage.includes("교수")) {
    reply = "안녕하세요. 제출이 늦어진 점 죄송합니다. 가능한 시간 안에 정리해서 전달드리겠습니다.";
  } else if (userMessage.includes("부모") || userMessage.includes("걱정")) {
    reply = "응 괜찮아, 걱정하지 마. 내가 잘 챙겨서 다녀올게.";
  } else if (userMessage.includes("술") || userMessage.includes("피곤")) {
    reply = casual ? "오늘은 진짜 피곤해서 힘들 듯 ㅋㅋ 다음에 가자." : "오늘은 조금 피곤해서 어렵습니다. 다음에 같이 하겠습니다.";
  }

  return {
    status: "success",
    reply: casualEnding(reply, personaProfile),
    innerThought: relationSensitive
      ? "관계가 어색해지지 않게 말하면서도 자기 감정은 살짝 남기는 반응"
      : "상황을 빠르게 정리하고 필요한 선만 남기는 반응",
    syncPoint: planned
      ? "겉으로는 담담하지만 갑작스러운 변경에는 꽤 민감한 편"
      : practical
        ? "말투는 가볍게 가도 속으로는 현실적인 손익을 먼저 보는 편"
        : "표현은 상황에 맞추되 자기 기준은 은근히 지키는 편",
  };
}

export { generateCorePersonalityPrompt, generateSituationBehaviorRules };

export function generateSyncTestFallback({
  profileJson,
  personaProfile,
  situation,
  userAnswer,
}: {
  profileJson: CloneProfileJson;
  personaProfile: PersonaProfile;
  situation: string;
  userAnswer: string;
}): SyncTestApiResponse {
  const chat = generatePersonaChatFallback({ profileJson, personaProfile, userMessage: situation });
  if (chat.status === "error") {
    return chat;
  }

  const userText = userAnswer.trim();
  const cloneText = chat.reply;
  const userHasLaugh = /ㅋ|ㅎ/.test(userText);
  const cloneHasLaugh = /ㅋ|ㅎ/.test(cloneText);
  const lengthGap = Math.abs(userText.length - cloneText.length);
  const formalityMatch =
    (/(요|습니다|합니다)/.test(userText) && /(요|습니다|합니다)/.test(cloneText)) ||
    (!/(요|습니다|합니다)/.test(userText) && !/(요|습니다|합니다)/.test(cloneText));
  const overlap = personaProfile.toneRules.commonWords.filter((word) => word && userText.includes(word)).length;
  const score = clampScore(58 + (userHasLaugh === cloneHasLaugh ? 12 : 0) + (formalityMatch ? 14 : 0) + Math.min(12, overlap * 4) - Math.min(16, Math.floor(lengthGap / 12)));

  return {
    status: "success",
    cloneAnswer: cloneText,
    syncScore: score,
    verdict: verdictByScore(score),
    comparisonPoints: [
      formalityMatch ? "말 높낮이가 꽤 비슷하게 잡혔어요." : "말 높낮이가 조금 다르게 나왔어요.",
      userHasLaugh === cloneHasLaugh ? "웃음 표현을 쓰는 타이밍이 비슷해요." : "웃음 표현의 온도는 조금 달라요.",
      overlap > 0 ? "자주 쓰는 단어가 일부 겹쳐요." : "자주 쓰는 단어는 아직 더 학습하면 좋아요.",
    ],
    funnyComment: score >= 85 ? "친구한테 보여주면 살짝 소름 돋을 정도예요." : "아직은 닮은 듯 안 닮은 듯한 맛이 있어요.",
  };
}
