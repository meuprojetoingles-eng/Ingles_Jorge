import type { SpeakMode } from "./speak-mode";

/** Shared voice-call resume rules for the live hook, the call page and tests. */

export const ASK_SAM_TIMEOUT_MS = 45_000;
export const FLAG_SAFETY_TIMEOUT_MS = 8_000;
export const RESUME_DEBOUNCE_MS = 80;
/** Wait for a natural pause before sending the learner's turn to Sam. */
export const USER_UTTERANCE_PAUSE_MS = 1_800;
/** Let Sam finish speaking before opening the mic again. */
export const LISTEN_AFTER_SAM_MS = 900;
export const RECOGNITION_RESTART_MS = 400;

export const ASK_SAM_TIMEOUT_MESSAGE = "A resposta de Sam demorou demais. Tente falar de novo.";
export const MIC_ENDED_MESSAGE =
  "O microfone parou. Toque em Reconectar microfone para continuar a chamada.";
export const MIC_RECONNECT_FAILED_MESSAGE =
  "Não foi possível religar o microfone. Toque em Reconectar microfone ou recarregue a página.";

export type MicTrackLike = {
  readyState: string;
  kind?: string;
};

export type MicStreamLike = {
  getAudioTracks: () => MicTrackLike[];
};

export function microphoneNeedsRestart(stream: MicStreamLike | null | undefined): boolean {
  if (!stream) return true;
  const tracks = stream.getAudioTracks();
  if (tracks.length === 0) return true;
  return tracks.every((track) => track.readyState === "ended");
}

export function shouldResumeVoiceCall(
  visibilityState: DocumentVisibilityState | string,
  callActive: boolean,
): boolean {
  return callActive && visibilityState === "visible";
}

export function shouldHoldWakeLock(status: string): boolean {
  return status === "connected";
}

export function canUseWakeLock(
  nav: { wakeLock?: { request?: unknown } } | null | undefined = typeof navigator === "undefined"
    ? undefined
    : navigator,
): boolean {
  return typeof nav?.wakeLock?.request === "function";
}

export function speechLooksIdle(
  synth: { speaking?: boolean; pending?: boolean } | null | undefined,
): boolean {
  if (!synth) return true;
  return !synth.speaking && !synth.pending;
}

export type RecognitionSegment = { isFinal: boolean; transcript: string };

/** Only consume new Web Speech segments so we do not double-count earlier finals. */
export function takeFinalRecognitionSegments(
  results: RecognitionSegment[],
  resultIndex: number,
): { finals: string[]; hasInterim: boolean } {
  const finals: string[] = [];
  let hasInterim = false;
  for (let index = resultIndex; index < results.length; index++) {
    const item = results[index];
    const transcript = item?.transcript.trim();
    if (!transcript) continue;
    if (item.isFinal) finals.push(transcript);
    else hasInterim = true;
  }
  return { finals, hasInterim };
}

export function latestInterimTranscript(results: RecognitionSegment[], resultIndex: number): string {
  let interim = "";
  for (let index = resultIndex; index < results.length; index++) {
    const item = results[index];
    if (!item?.isFinal && item.transcript.trim()) interim = item.transcript.trim();
  }
  return interim;
}

export function mergeUtteranceBuffer(parts: string[]): string {
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

const SHORT_SAM_REPLIES = new Set([
  "yes",
  "yeah",
  "yep",
  "no",
  "nope",
  "ok",
  "okay",
  "sure",
  "right",
  "correct",
  "wrong",
  "sim",
  "não",
  "nao",
]);

/** Drop one-word noise and echo fragments before they become a Sam turn. */
export function shouldSendUtteranceToSam(text: string, speakMode: SpeakMode = "english"): boolean {
  const normalized = text.trim().replace(/\s+/g, " ");
  if (!normalized) return false;
  const words = normalized.split(" ").filter(Boolean);
  if (speakMode === "portuguese") {
    if (words.length >= 2) return true;
    if (normalized.length >= 10) return true;
  } else {
    if (words.length >= 3) return true;
    if (normalized.length >= 18) return true;
  }
  if (words.length === 1 && SHORT_SAM_REPLIES.has(words[0]!.toLowerCase())) return true;
  if (words.length === 2 && SHORT_SAM_REPLIES.has(words[0]!.toLowerCase())) return true;
  return false;
}

export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit,
  timeoutMs: number,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(input, { ...init, signal: controller.signal });
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error(ASK_SAM_TIMEOUT_MESSAGE);
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
