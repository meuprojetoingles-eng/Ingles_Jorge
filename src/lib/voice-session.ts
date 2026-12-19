/** Shared voice-call resume rules for the live hook, the call page and tests. */

export const ASK_SAM_TIMEOUT_MS = 45_000;
export const FLAG_SAFETY_TIMEOUT_MS = 8_000;
export const RESUME_DEBOUNCE_MS = 80;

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
