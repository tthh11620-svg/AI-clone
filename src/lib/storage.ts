import type {
  AnswerMap,
  PersonaChatResult,
  PersonaFeedback,
  CloneProfileJson,
  PersonaId,
  PersonaProfile,
  PersonaWorkspaceState,
  SituationType,
  SyncTestResult,
  StoredAnswerState,
} from "@/types";

const keys = {
  answerState: "qa-ai-clone:answer-state",
  personaState: "qa-ai-clone:persona-state",
};

const defaultSituationType: SituationType = "가벼운 일상 대화";

function canUseStorage(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function readJson<T>(key: string): T | null {
  if (!canUseStorage()) {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  if (!canUseStorage()) {
    return;
  }

  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can fail in private browsing or quota-limited environments.
  }
}

function createDefaultPersonaState(): PersonaWorkspaceState {
  return {
    personaProfiles: [],
    selectedPersonaId: null,
    selectedSituationType: defaultSituationType,
    userContext: "",
    customToneMemo: "",
    generatedCoreThinkingRules: null,
    generatedPersonaReplyPrompt: null,
    generatedReplyVariants: null,
    chatHistoryByPersona: {},
    syncTestHistory: [],
    personaFeedback: [],
    lastPlaygroundInput: "",
    lastSyncSituation: "",
    lastSyncUserAnswer: "",
    updatedAt: null,
  };
}

export function saveAnswers(answers: AnswerMap): StoredAnswerState {
  const previousState = getAnswerState();
  const state: StoredAnswerState = {
    answers,
    profileJson: null,
    createdAt: previousState.createdAt ?? new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  writeJson(keys.answerState, state);
  return state;
}

export function getAnswerState(): StoredAnswerState {
  const saved = readJson<StoredAnswerState>(keys.answerState);

  if (!saved || typeof saved !== "object" || !("answers" in saved)) {
    return {
      answers: {},
      profileJson: null,
      createdAt: null,
      updatedAt: null,
    };
  }

  return {
    answers: saved.answers ?? {},
    profileJson: saved.profileJson ?? null,
    createdAt: saved.createdAt ?? saved.updatedAt ?? null,
    updatedAt: saved.updatedAt ?? null,
  };
}

export function getAnswers(): AnswerMap {
  return getAnswerState().answers;
}

export function saveProfileJson(profileJson: CloneProfileJson): StoredAnswerState {
  const previousState = getAnswerState();
  const now = new Date().toISOString();
  const state: StoredAnswerState = {
    answers: previousState.answers,
    profileJson,
    createdAt: previousState.createdAt ?? now,
    updatedAt: now,
  };

  writeJson(keys.answerState, state);
  return state;
}

export function saveCoreThinkingRules(coreThinkingRules: string): PersonaWorkspaceState {
  const previousState = getPersonaState();

  return savePersonaState({
    ...previousState,
    generatedCoreThinkingRules: coreThinkingRules,
  });
}

export function getProfileJson(): CloneProfileJson | null {
  return getAnswerState().profileJson ?? null;
}

export function getPersonaState(): PersonaWorkspaceState {
  const saved = readJson<PersonaWorkspaceState>(keys.personaState);

  if (!saved || typeof saved !== "object") {
    return createDefaultPersonaState();
  }

  return {
    personaProfiles: Array.isArray(saved.personaProfiles) ? saved.personaProfiles : [],
    selectedPersonaId: saved.selectedPersonaId ?? null,
    selectedSituationType: saved.selectedSituationType ?? defaultSituationType,
    userContext: saved.userContext ?? "",
    customToneMemo: saved.customToneMemo ?? "",
    generatedCoreThinkingRules: saved.generatedCoreThinkingRules ?? null,
    generatedPersonaReplyPrompt: saved.generatedPersonaReplyPrompt ?? null,
    generatedReplyVariants: saved.generatedReplyVariants ?? null,
    chatHistoryByPersona:
      saved.chatHistoryByPersona && typeof saved.chatHistoryByPersona === "object" ? saved.chatHistoryByPersona : {},
    syncTestHistory: Array.isArray(saved.syncTestHistory) ? saved.syncTestHistory : [],
    personaFeedback: Array.isArray(saved.personaFeedback) ? saved.personaFeedback : [],
    lastPlaygroundInput: saved.lastPlaygroundInput ?? "",
    lastSyncSituation: saved.lastSyncSituation ?? "",
    lastSyncUserAnswer: saved.lastSyncUserAnswer ?? "",
    updatedAt: saved.updatedAt ?? null,
  };
}

export function savePersonaState(nextState: PersonaWorkspaceState): PersonaWorkspaceState {
  const state = {
    ...nextState,
    updatedAt: new Date().toISOString(),
  };

  writeJson(keys.personaState, state);
  return state;
}

export function savePersonaProfile(profile: PersonaProfile): PersonaWorkspaceState {
  const previousState = getPersonaState();
  const existingIndex = previousState.personaProfiles.findIndex((item) => item.id === profile.id);
  const personaProfiles =
    existingIndex >= 0
      ? previousState.personaProfiles.map((item) => (item.id === profile.id ? profile : item))
      : [profile, ...previousState.personaProfiles];

  return savePersonaState({
    ...previousState,
    personaProfiles,
    selectedPersonaId: profile.id,
  });
}

export function deletePersonaProfile(personaId: PersonaId): PersonaWorkspaceState {
  const previousState = getPersonaState();
  const personaProfiles = previousState.personaProfiles.filter((profile) => profile.id !== personaId);
  const selectedPersonaId =
    previousState.selectedPersonaId === personaId ? (personaProfiles[0]?.id ?? null) : previousState.selectedPersonaId;

  return savePersonaState({
    ...previousState,
    personaProfiles,
    selectedPersonaId,
  });
}

export function selectPersonaProfile(personaId: PersonaId | null): PersonaWorkspaceState {
  const previousState = getPersonaState();
  return savePersonaState({
    ...previousState,
    selectedPersonaId: personaId,
  });
}

export function savePersonaChatResult(result: PersonaChatResult): PersonaWorkspaceState {
  const previousState = getPersonaState();
  const previousHistory = previousState.chatHistoryByPersona[result.personaId] ?? [];

  return savePersonaState({
    ...previousState,
    selectedPersonaId: result.personaId,
    lastPlaygroundInput: result.input,
    chatHistoryByPersona: {
      ...previousState.chatHistoryByPersona,
      [result.personaId]: [result, ...previousHistory].slice(0, 30),
    },
  });
}

export function clearPersonaChatHistory(personaId: PersonaId): PersonaWorkspaceState {
  const previousState = getPersonaState();
  const nextHistory = { ...previousState.chatHistoryByPersona };
  delete nextHistory[personaId];

  return savePersonaState({
    ...previousState,
    chatHistoryByPersona: nextHistory,
    lastPlaygroundInput: "",
  });
}

export function savePersonaFeedback(feedback: PersonaFeedback): PersonaWorkspaceState {
  const previousState = getPersonaState();

  return savePersonaState({
    ...previousState,
    personaFeedback: [feedback, ...previousState.personaFeedback].slice(0, 80),
  });
}

export function saveSyncTestResult(result: SyncTestResult): PersonaWorkspaceState {
  const previousState = getPersonaState();

  return savePersonaState({
    ...previousState,
    selectedPersonaId: result.personaId,
    lastSyncSituation: result.situation,
    lastSyncUserAnswer: result.userAnswer,
    syncTestHistory: [result, ...previousState.syncTestHistory].slice(0, 30),
  });
}

export function clearAnswers(): void {
  if (!canUseStorage()) {
    return;
  }

  try {
    window.localStorage.removeItem(keys.answerState);
  } catch {
    // Storage can fail in private browsing or quota-limited environments.
  }
}

export function clearAll(): void {
  clearAnswers();
}
