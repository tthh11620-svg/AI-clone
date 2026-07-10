export type AxisId =
  | "values_priority"
  | "personality_self"
  | "lifestyle_daily"
  | "consumption_taste"
  | "ambition_future"
  | "social_interest"
  | "decision_style"
  | "emotional_response";

export type AnswerOption = "A" | "B";
export type ZoneLevel = 1 | 2 | 3 | 4;
export type CoreScoreValue = 0 | 33 | 67 | 100;

export interface AxisZone {
  level: ZoneLevel;
  scoreValue: CoreScoreValue;
  zoneName: string;
  cloneLabel: string;
  motivation: string;
  thinkingFilter: string;
  judgmentStyle: string;
  behaviorPattern: string;
  dialogueRule: string;
}

export interface AxisDefinition {
  axisId: AxisId;
  title: string;
  shortTitle: string;
  description: string;
  lowPole: string;
  highPole: string;
  zones: AxisZone[];
}

export type AxisMasterData = AxisDefinition;
export type CloneAxisDefinition = AxisDefinition;

export interface CoreQuestion {
  id: string;
  axisId: AxisId;
  question: string;
  options: {
    A: string;
    B: string;
  };
}

export type CloneQuestion = CoreQuestion;
export type AnswerMap = Record<string, AnswerOption>;

export interface StoredAnswerState {
  answers: AnswerMap;
  profileJson?: CloneProfileJson | null;
  createdAt?: string | null;
  updatedAt: string | null;
}

export interface AxisAnswerSummary {
  axisId: AxisId;
  title: string;
  shortTitle: string;
  lowPole: string;
  highPole: string;
  totalCount: number;
  answeredCount: number;
  aCount: number;
  bCount: number;
  highPoleRatio: number;
}

export interface AxisProfileResult {
  axis_id: AxisId;
  title: string;
  low_pole: string;
  high_pole: string;
  n_total: number;
  n_a: number;
  n_b: number;
  score_number: CoreScoreValue;
  score_percent: string;
  zone_level: ZoneLevel;
  zone_name: string;
  clone_label: string;
  motivation: string;
  thinking_filter: string;
  judgment_style: string;
  behavior_pattern: string;
  dialogue_rule: string;
}

export interface CloneProfileGlobalSummary {
  clone_nickname: string;
  one_line_summary: string;
  signature_line: string;
  pain_points: string[];
  dominant_patterns: string[];
  conversation_style_summary: string;
  judgment_summary: string;
  emotional_summary: string;
  interpretation_warning: string;
}

export interface CloneProfileJson {
  schema_version: "4.0";
  status: "success";
  profile_type: "qna_8_axis_4_zone_core_personality";
  question_count_total: 24;
  question_count_per_axis: 3;
  score_steps: CoreScoreValue[];
  zone_system: "4_zone";
  axes: Record<AxisId, AxisProfileResult>;
  global_summary: CloneProfileGlobalSummary;
}

export type {
  AnalyzeToneApiResponse,
  ApiErrorResponse,
  ChatHistoryByPersona,
  ConfidenceLevel,
  CoreThinkingRules,
  GeneratedReplyVariants,
  KakaoMessage,
  PersonaCreateInput,
  PersonaChatApiResponse,
  PersonaChatResult,
  PersonaFeedback,
  PersonaId,
  PersonaProfile,
  PersonaReplyPromptInput,
  PersonaToneAnalysisPromptInput,
  PersonaToneAnalysisResult,
  PersonaToneRules,
  PersonaWorkspaceState,
  SituationType,
  SyncTestApiResponse,
  SyncTestResult,
} from "./persona";
