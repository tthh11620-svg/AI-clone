import type { CloneProfileJson } from "@/types";

export type PersonaId = string;

export type ConfidenceLevel = "low" | "medium" | "high";

export type SituationType =
  | "위로/공감"
  | "사과"
  | "거절"
  | "갈등/서운함 표현"
  | "가벼운 일상 대화"
  | "부탁"
  | "선택 고민"
  | "기타";

export interface PersonaToneRules {
  formality: string;
  messageLength: string;
  sentenceEndingStyle: string[];
  punctuationStyle: string;
  emotionExpression: string;
  humorStyle: string;
  directness: string;
  commonReactions: string[];
  commonWords: string[];
  doRules: string[];
  avoidRules: string[];
  exampleReplies: string[];
}

export interface PersonaProfile {
  id: PersonaId;
  name: string;
  relationshipLabel: string;
  description?: string;
  sourceSummary?: string;
  targetSpeaker?: string;
  confidence?: ConfidenceLevel;
  toneRules: PersonaToneRules;
  sampleMessages: string[];
  createdAt: string;
  updatedAt: string;
}

export interface PersonaToneAnalysisPromptInput {
  personaName: string;
  relationshipLabel: string;
  rawMessages: string;
  targetSpeaker?: string;
  userDescription?: string;
}

export interface PersonaToneAnalysisResult {
  personaName: string;
  relationshipLabel: string;
  sourceSummary: string;
  toneRules: PersonaToneRules;
  confidence: ConfidenceLevel;
  warnings: string[];
}

export interface PersonaCreateInput {
  name: string;
  relationshipLabel: string;
  rawMessages: string;
  description?: string;
  targetSpeaker?: string;
  sourceSummary?: string;
  confidence?: ConfidenceLevel;
  sampleMessages?: string[];
  toneRulesOverride?: PersonaToneRules | null;
}

export type CoreThinkingRules = string;

export interface PersonaReplyPromptInput {
  profileJson: CloneProfileJson;
  coreThinkingRules: CoreThinkingRules;
  personaProfile: PersonaProfile;
  situationType: SituationType;
  userContext: string;
  customToneMemo?: string;
}

export interface GeneratedReplyVariants {
  naturalReply: string;
  softerReply: string;
  firmerReply: string;
  explanation: string;
}

export interface KakaoMessage {
  speaker: string;
  timestamp?: string;
  message: string;
}

export interface PersonaChatResult {
  status: "success";
  personaId: PersonaId;
  input: string;
  reply: string;
  innerThought: string;
  syncPoint: string;
  createdAt: string;
}

export interface SyncTestResult {
  status: "success";
  personaId: PersonaId;
  situation: string;
  userAnswer: string;
  cloneAnswer: string;
  syncScore: number;
  verdict: string;
  comparisonPoints: string[];
  funnyComment: string;
  createdAt: string;
}

export interface PersonaFeedback {
  personaId: PersonaId;
  userMessage: string;
  cloneReply: string;
  input?: string;
  reply?: string;
  feedback: "like" | "dislike";
  createdAt: string;
}

export type ChatHistoryByPersona = Record<PersonaId, PersonaChatResult[]>;

export interface AnalyzeToneApiSuccess {
  status: "success";
  personaProfile: PersonaProfile;
  warnings?: string[];
}

export interface ApiErrorResponse {
  status: "error";
  message: string;
  details?: string;
}

export type AnalyzeToneApiResponse = AnalyzeToneApiSuccess | ApiErrorResponse;

export type PersonaChatApiResponse =
  | {
      status: "success";
      reply: string;
      innerThought: string;
      innerReason?: string;
      syncPoint: string;
    }
  | ApiErrorResponse;

export type SyncTestApiResponse =
  | {
      status: "success";
      cloneAnswer: string;
      syncScore: number;
      verdict: string;
      comparisonPoints: string[];
      funnyComment: string;
    }
  | ApiErrorResponse;

export interface PersonaWorkspaceState {
  personaProfiles: PersonaProfile[];
  selectedPersonaId: PersonaId | null;
  selectedSituationType: SituationType;
  userContext: string;
  customToneMemo: string;
  generatedCoreThinkingRules: CoreThinkingRules | null;
  generatedPersonaReplyPrompt: string | null;
  generatedReplyVariants: GeneratedReplyVariants | null;
  chatHistoryByPersona: ChatHistoryByPersona;
  syncTestHistory: SyncTestResult[];
  personaFeedback: PersonaFeedback[];
  lastPlaygroundInput: string;
  lastSyncSituation: string;
  lastSyncUserAnswer: string;
  updatedAt: string | null;
}
