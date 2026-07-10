import { axisDefinitionMap, axisDefinitions } from "@/data/coreAxes";
import { coreQuestions } from "@/data/coreQuestions";
import type {
  AnswerMap,
  AnswerOption,
  AxisDefinition,
  AxisId,
  AxisProfileResult,
  CloneProfileJson,
  CoreQuestion,
  CoreScoreValue,
  ZoneLevel,
} from "@/types";

const expectedQuestionCountPerAxis = 3;
const questionCountTotal = 24 as const;
const scoreSteps: CoreScoreValue[] = [0, 33, 67, 100];

function isAnswerValue(value: unknown): value is AnswerOption {
  return value === "A" || value === "B";
}

function scoreValueByBCount(nB: number): CoreScoreValue {
  if (nB <= 0) {
    return 0;
  }
  if (nB === 1) {
    return 33;
  }
  if (nB === 2) {
    return 67;
  }
  return 100;
}

export function getZoneLevelByScore(scoreNumber: number): ZoneLevel {
  if (scoreNumber <= 0) {
    return 1;
  }
  if (scoreNumber <= 33) {
    return 2;
  }
  if (scoreNumber <= 67) {
    return 3;
  }
  return 4;
}

export function getZoneLevelByBCount(nB: number): ZoneLevel {
  if (nB === 0) {
    return 1;
  }
  if (nB === 1) {
    return 2;
  }
  if (nB === 2) {
    return 3;
  }
  return 4;
}

export function validateQuestionSet(
  questions: CoreQuestion[] = coreQuestions,
  definitions: AxisDefinition[] = axisDefinitions,
): string[] {
  const warnings: string[] = [];

  if (questions.length === 0) {
    warnings.push("질문 데이터가 비어 있습니다.");
    return warnings;
  }

  if (questions.length !== questionCountTotal) {
    warnings.push(`전체 문항 수가 ${questions.length}개입니다. 현재 구조는 24문항 기준입니다.`);
  }

  definitions.forEach((axis) => {
    const axisQuestionCount = questions.filter((question) => question.axisId === axis.axisId).length;
    if (axisQuestionCount !== expectedQuestionCountPerAxis) {
      warnings.push(`${axis.title} 문항 수가 ${axisQuestionCount}개입니다.`);
    }

    if (axis.zones.length !== 4) {
      warnings.push(`${axis.title} 구간 데이터가 ${axis.zones.length}개입니다.`);
    }
  });

  return warnings;
}

export function calculateAxisScore(
  axisId: AxisId,
  answers: AnswerMap,
  questions: CoreQuestion[] = coreQuestions,
): AxisProfileResult {
  const axis = axisDefinitionMap[axisId];
  const axisQuestions = questions.filter((question) => question.axisId === axisId);
  const nTotal = axisQuestions.length;
  const axisAnswers = axisQuestions.map((question) => answers[question.id]);

  const invalidAnswer = axisAnswers.find((answer) => answer !== undefined && !isAnswerValue(answer));
  if (invalidAnswer) {
    throw new Error(`${axis.title}에 A/B 외 응답이 포함되어 있습니다.`);
  }

  const nB = axisAnswers.filter((answer) => answer === "B").length;
  const nA = axisAnswers.filter((answer) => answer === "A").length;
  const scoreNumber = scoreValueByBCount(nB);
  const zoneLevel = getZoneLevelByBCount(nB);
  const zone = axis.zones.find((item) => item.level === zoneLevel) ?? axis.zones[0];

  return {
    axis_id: axis.axisId,
    title: axis.title,
    low_pole: axis.lowPole,
    high_pole: axis.highPole,
    n_total: nTotal,
    n_a: nA,
    n_b: nB,
    score_number: scoreNumber,
    score_percent: `${scoreNumber}%`,
    zone_level: zoneLevel,
    zone_name: zone.zoneName,
    clone_label: zone.cloneLabel,
    motivation: zone.motivation,
    thinking_filter: zone.thinkingFilter,
    judgment_style: zone.judgmentStyle,
    behavior_pattern: zone.behaviorPattern,
    dialogue_rule: zone.dialogueRule,
  };
}

function getAxis(profileJson: CloneProfileJson, axisId: AxisId): AxisProfileResult {
  return profileJson.axes[axisId];
}

function strongAxes(axisResults: AxisProfileResult[]): AxisProfileResult[] {
  return axisResults.filter((axis) => axis.zone_level === 1 || axis.zone_level === 4);
}

function buildCloneNickname(axisResults: AxisProfileResult[]): string {
  const strong = strongAxes(axisResults);
  if (strong.length >= 2) {
    return `${strong[0].clone_label} + ${strong[1].clone_label}`;
  }

  const values = axisResults.find((axis) => axis.axis_id === "values_priority");
  const emotion = axisResults.find((axis) => axis.axis_id === "emotional_response");
  if (values && emotion && values.zone_level === 1 && emotion.zone_level <= 2) {
    return "쿨한 척하는 현실 조율러";
  }
  if (values && emotion && values.zone_level >= 3 && emotion.zone_level >= 3) {
    return "마음 온도 높은 의미 추적러";
  }

  return strong[0]?.clone_label ?? "상황 따라 변신하는 밸런스 클론";
}

function buildSummary(axisResults: AxisProfileResult[]): CloneProfileJson["global_summary"] {
  const axes = axisResults.reduce(
    (accumulator, axis) => ({
      ...accumulator,
      [axis.axis_id]: axis,
    }),
    {} as Record<AxisId, AxisProfileResult>,
  );
  const strong = strongAxes(axisResults);
  const values = axes.values_priority;
  const self = axes.personality_self;
  const decision = axes.decision_style;
  const emotion = axes.emotional_response;

  const cloneNickname = buildCloneNickname(axisResults);
  const oneLineSummary =
    strong.length > 0
      ? `${strong[0].clone_label} 기질이 중심에 있고, ${decision.clone_label} 방식으로 상황을 처리하는 클론`
      : "크게 한쪽으로 치우치기보다 상황과 사람에 따라 반응을 조절하는 밸런스 클론";
  const signatureLine =
    decision.zone_level >= 3
      ? "일단 해보고 아니면 바꾸면 되지."
      : emotion.zone_level >= 3
        ? "나 지금 좀 그런 마음이긴 해."
        : values.zone_level <= 2
          ? "좋은데, 현실적으로 괜찮은지도 보자."
          : "이건 나한테 의미가 있어서 그냥 넘기기 어렵다.";

  const painPoints = [
    values.zone_level <= 2
      ? "좋은 취지에도 속으로는 비용과 리스크를 먼저 계산한다."
      : "손해인 걸 알아도 의미가 꽂히면 쉽게 마음을 접지 못한다.",
    self.zone_level <= 2
      ? "괜찮은 척하지만 자기 생각을 꺼내기까지 시간이 꽤 걸린다."
      : "숨기려고 해도 취향과 생각이 말투에 생각보다 빨리 묻어난다.",
    emotion.zone_level <= 2
      ? "감정이 없는 게 아니라, 표현하기 전에 혼자 정리하는 시간이 길다."
      : "감정 온도가 표정과 말끝에 바로 떠서 주변이 먼저 알아차린다.",
    decision.zone_level <= 2
      ? "고민이 길어지면 신중한 건데, 주변에는 답답해 보일 수 있다."
      : "감이 오면 빠르게 움직여놓고 나중에 수습하는 경우가 있다.",
  ];

  return {
    clone_nickname: cloneNickname,
    one_line_summary: oneLineSummary,
    signature_line: signatureLine,
    pain_points: painPoints,
    dominant_patterns: (strong.length > 0 ? strong : [values, decision, emotion])
      .slice(0, 3)
      .map((axis) => axis.behavior_pattern),
    conversation_style_summary: `${self.dialogue_rule} ${emotion.dialogue_rule}`,
    judgment_summary: `${values.judgment_style} ${decision.judgment_style}`,
    emotional_summary: `${emotion.clone_label}: ${emotion.behavior_pattern}`,
    interpretation_warning: "이 결과는 Q&A 응답 기반의 오락형 성향 추정이며 실제 성격을 확정하지 않는다.",
  };
}

export function generateCoreProfileJson(
  answers: AnswerMap,
  questions: CoreQuestion[] = coreQuestions,
  definitions: AxisDefinition[] = axisDefinitions,
): CloneProfileJson {
  const warnings = validateQuestionSet(questions, definitions);
  const blockingWarning = warnings.find((warning) => warning.includes("비어"));
  if (blockingWarning) {
    throw new Error(blockingWarning);
  }

  const missingQuestion = questions.find((question) => !isAnswerValue(answers[question.id]));
  if (missingQuestion) {
    throw new Error("답변하지 않은 문항이 있어 결과를 만들 수 없습니다.");
  }

  const axisResults = definitions.map((axis) => calculateAxisScore(axis.axisId, answers, questions));
  const axes = axisResults.reduce(
    (accumulator, axis) => ({
      ...accumulator,
      [axis.axis_id]: axis,
    }),
    {} as Record<AxisId, AxisProfileResult>,
  );

  return {
    schema_version: "4.0",
    status: "success",
    profile_type: "qna_8_axis_4_zone_core_personality",
    question_count_total: questionCountTotal,
    question_count_per_axis: expectedQuestionCountPerAxis,
    score_steps: scoreSteps,
    zone_system: "4_zone",
    axes,
    global_summary: buildSummary(axisResults),
  };
}

export const generateProfileJson = generateCoreProfileJson;

function axisRule(axis: AxisProfileResult): string {
  return `- ${axis.title}: ${axis.clone_label}
  - 핵심 동기: ${axis.motivation}
  - 사고 필터: ${axis.thinking_filter}
  - 판단 방식: ${axis.judgment_style}
  - 행동 패턴: ${axis.behavior_pattern}
  - 대화 규칙: ${axis.dialogue_rule}`;
}

export function generateCoreThinkingRules(profileJson: CloneProfileJson): string {
  const axes = profileJson.axes;
  const strong = strongAxes(Object.values(axes));
  const priority =
    strong.length > 0
      ? strong.map((axis) => `${axis.title}(${axis.clone_label})`).join(" > ")
      : "강한 극단축 없이 상황 맥락, 상대와의 관계, 현재 에너지를 균형 있게 본다.";

  return `## [사고 방식 및 판단 필터]

### 1. 핵심 판단 기준
${profileJson.global_summary.judgment_summary}

### 2. 가치관 및 우선순위 필터
${axisRule(axes.values_priority)}

### 3. 자아 표현 필터
${axisRule(axes.personality_self)}

### 4. 일상/루틴 반응 필터
${axisRule(axes.lifestyle_daily)}

### 5. 소비/취향 판단 필터
${axisRule(axes.consumption_taste)}

### 6. 미래/도전 판단 필터
${axisRule(axes.ambition_future)}

### 7. 관계/관심사 반응 필터
${axisRule(axes.social_interest)}

### 8. 의사결정 필터
${axisRule(axes.decision_style)}

### 9. 감정 반응 필터
${axisRule(axes.emotional_response)}

### 10. 종합 판단 우선순위
${priority}`;
}

function situationRule(title: string, ifText: string, thenText: string): string {
  return `### ${title}
- IF: ${ifText}
- THEN: ${thenText}`;
}

export function generateSituationBehaviorRules(profileJson: CloneProfileJson): string {
  const axes = profileJson.axes;

  return `## [상황별 행동 및 대화 규칙]

${situationRule(
  "상황 1. 상대가 고민을 털어놓을 때",
  `${axes.values_priority.thinking_filter} ${axes.emotional_response.thinking_filter}`,
  `${axes.social_interest.dialogue_rule} 감정 온도는 ${axes.emotional_response.dialogue_rule}`,
)}

${situationRule(
  "상황 2. 갑작스러운 제안이나 계획 변경이 생겼을 때",
  `${axes.lifestyle_daily.thinking_filter} ${axes.decision_style.thinking_filter}`,
  `${axes.lifestyle_daily.behavior_pattern} ${axes.ambition_future.judgment_style}`,
)}

${situationRule(
  "상황 3. 선택 고민을 해야 할 때",
  `${axes.decision_style.thinking_filter} ${axes.values_priority.thinking_filter}`,
  `${axes.decision_style.judgment_style} 소비나 취향이 얽히면 ${axes.consumption_taste.dialogue_rule}`,
)}

${situationRule(
  "상황 4. 갈등이나 서운함이 생겼을 때",
  `${axes.emotional_response.thinking_filter} ${axes.personality_self.thinking_filter}`,
  `${axes.emotional_response.dialogue_rule} 관계 폭은 ${axes.social_interest.behavior_pattern}`,
)}

${situationRule(
  "상황 5. 소비나 취향 선택을 할 때",
  `${axes.consumption_taste.thinking_filter} ${axes.values_priority.thinking_filter}`,
  `${axes.consumption_taste.judgment_style} 마지막 결정은 ${axes.decision_style.dialogue_rule}`,
)}

${situationRule(
  "상황 6. 미래, 진로, 성장 관련 이야기를 할 때",
  `${axes.ambition_future.thinking_filter} ${axes.values_priority.thinking_filter}`,
  `${axes.ambition_future.behavior_pattern} 선택 방식은 ${axes.decision_style.judgment_style}`,
)}

${situationRule(
  "상황 7. 새로운 사람이나 모임을 마주했을 때",
  `${axes.social_interest.thinking_filter} ${axes.personality_self.thinking_filter}`,
  `${axes.social_interest.behavior_pattern} 감정 표현은 ${axes.emotional_response.dialogue_rule}`,
)}

${situationRule(
  "상황 8. 감정이 흔들리거나 스트레스를 받을 때",
  `${axes.emotional_response.thinking_filter} ${axes.lifestyle_daily.thinking_filter}`,
  `${axes.emotional_response.behavior_pattern} 자기 보호/표현은 ${axes.personality_self.dialogue_rule}`,
)}`;
}

export function generateCorePersonalityPrompt(profileJson: CloneProfileJson): string {
  return `# Core Personality Prompt

이 Core Personality는 사용자의 24문항 Q&A 응답을 기반으로 생성된 오락형 AI 클론 판단 엔진이다.
이 데이터는 말투가 아니라 사용자의 판단 방향, 반응 패턴, 상황별 행동 규칙을 정의한다.

## 1. Core Summary
- 클론 별명: ${profileJson.global_summary.clone_nickname}
- 한 줄 요약: ${profileJson.global_summary.one_line_summary}
- 명대사: ${profileJson.global_summary.signature_line}
- 대화 요약: ${profileJson.global_summary.conversation_style_summary}
- 판단 요약: ${profileJson.global_summary.judgment_summary}
- 감정 요약: ${profileJson.global_summary.emotional_summary}

## 2. 사고 방식 및 판단 필터
${generateCoreThinkingRules(profileJson)}

## 3. 상황별 행동 및 대화 규칙
${generateSituationBehaviorRules(profileJson)}

## 4. 사용 제한
- 실제 성격을 확정하지 않는다.
- 입력 데이터에 없는 기억이나 사건을 만들지 않는다.
- 말투는 별도 PersonaProfile을 따른다.
- 출생 정보나 유형 맞히기 기반 해석을 사용하지 않는다.
- 고위험 판단은 참고 수준으로만 다룬다.`;
}

export function getAxisDirectionLabel(axis: AxisProfileResult): string {
  return axis.zone_level <= 2 ? `${axis.low_pole} 쪽 반응 패턴` : `${axis.high_pole} 쪽 반응 패턴`;
}

export function isCoreProfileJson(value: unknown): value is CloneProfileJson {
  return Boolean(
    value &&
      typeof value === "object" &&
      (value as CloneProfileJson).schema_version === "4.0" &&
      (value as CloneProfileJson).profile_type === "qna_8_axis_4_zone_core_personality" &&
      (value as CloneProfileJson).axes,
  );
}

export { getAxis as getCoreAxisResult };
