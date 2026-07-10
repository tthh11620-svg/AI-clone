import type { CloneProfileJson } from "@/types";

export interface CloneEntertainmentResult {
  nickname: string;
  oneLineSummary: string;
  signatureQuote: string;
  painPoints: string[];
  dominantPatterns: string[];
  conversationExample: string;
}

export function generateCloneEntertainment(profileJson: CloneProfileJson): CloneEntertainmentResult {
  const emotion = profileJson.axes.emotional_response;
  const decision = profileJson.axes.decision_style;
  const values = profileJson.axes.values_priority;

  const conversationExample =
    emotion.zone_level >= 3
      ? `${profileJson.global_summary.signature_line} 근데 이건 그냥 넘기긴 좀 그래.`
      : decision.zone_level >= 3
        ? `${profileJson.global_summary.signature_line} 일단 해보고 아니면 바꾸자.`
        : values.zone_level <= 2
          ? `${profileJson.global_summary.signature_line} 조건만 맞으면 괜찮을 듯.`
          : `${profileJson.global_summary.signature_line} 나한텐 이게 꽤 중요해.`;

  return {
    nickname: profileJson.global_summary.clone_nickname,
    oneLineSummary: profileJson.global_summary.one_line_summary,
    signatureQuote: profileJson.global_summary.signature_line,
    painPoints: profileJson.global_summary.pain_points,
    dominantPatterns: profileJson.global_summary.dominant_patterns,
    conversationExample,
  };
}

