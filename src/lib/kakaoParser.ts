import type { KakaoMessage } from "@/types";

const bracketPattern = /^\[([^\]]+)\]\s+\[([^\]]+)\]\s*(.*)$/;
const datedPattern =
  /^(\d{2,4}\.\s*\d{1,2}\.\s*\d{1,2}\.?\s*)?((오전|오후)\s*\d{1,2}:\d{2}),\s*([^:]+)\s*:\s*(.*)$/;
const simplePattern = /^([^:[\]\n]{1,40})\s*:\s*(.+)$/;

function unique(values: string[]): string[] {
  return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));
}

function normalizeSpeaker(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function parseLine(line: string): KakaoMessage | null {
  const trimmed = line.trim();

  if (!trimmed) {
    return null;
  }

  const bracketMatch = trimmed.match(bracketPattern);
  if (bracketMatch) {
    return {
      speaker: normalizeSpeaker(bracketMatch[1]),
      timestamp: bracketMatch[2].trim(),
      message: bracketMatch[3].trim(),
    };
  }

  const datedMatch = trimmed.match(datedPattern);
  if (datedMatch) {
    return {
      speaker: normalizeSpeaker(datedMatch[4]),
      timestamp: datedMatch[2].trim(),
      message: datedMatch[5].trim(),
    };
  }

  const simpleMatch = trimmed.match(simplePattern);
  if (simpleMatch) {
    return {
      speaker: normalizeSpeaker(simpleMatch[1]),
      message: simpleMatch[2].trim(),
    };
  }

  return null;
}

function isUsefulMessage(message: string): boolean {
  const trimmed = message.trim();
  if (!trimmed) {
    return false;
  }

  if (/^(사진|동영상|음성메시지|이모티콘|파일)$/i.test(trimmed)) {
    return false;
  }

  if (/^(https?:\/\/\S+)$/.test(trimmed)) {
    return false;
  }

  return true;
}

export function parseKakaoMessages(rawText: string): KakaoMessage[] {
  return rawText
    .split(/\r?\n/)
    .map(parseLine)
    .filter((message): message is KakaoMessage => Boolean(message))
    .filter((message) => isUsefulMessage(message.message));
}

export function extractKakaoSpeakers(rawText: string): string[] {
  return unique(parseKakaoMessages(rawText).map((message) => message.speaker));
}

export function filterMessagesBySpeaker(rawText: string, speakerName: string): string[] {
  const target = normalizeSpeaker(speakerName);
  if (!target) {
    return [];
  }

  const parsedMessages = parseKakaoMessages(rawText);
  if (parsedMessages.length === 0) {
    return rawText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 80);
  }

  return parsedMessages
    .filter((message) => normalizeSpeaker(message.speaker) === target)
    .map((message) => message.message)
    .filter(isUsefulMessage)
    .slice(0, 80);
}
