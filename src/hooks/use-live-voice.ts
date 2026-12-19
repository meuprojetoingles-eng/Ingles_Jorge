import { useCallback, useEffect, useRef, useState } from "react";

import { isRegister, type Register } from "@/lib/register";
import { isSpeakMode, recognitionLang, type SpeakMode } from "@/lib/speak-mode";
import { isDifficulty, type Difficulty } from "@/lib/topics";
import {
  ASK_SAM_TIMEOUT_MS,
  canUseWakeLock,
  fetchWithTimeout,
  FLAG_SAFETY_TIMEOUT_MS,
  MIC_ENDED_MESSAGE,
  MIC_RECONNECT_FAILED_MESSAGE,
  microphoneNeedsRestart,
  LISTEN_AFTER_SAM_MS,
  latestInterimTranscript,
  mergeUtteranceBuffer,
  RECOGNITION_RESTART_MS,
  RESUME_DEBOUNCE_MS,
  shouldHoldWakeLock,
  shouldResumeVoiceCall,
  speechLooksIdle,
  shouldSendUtteranceToSam,
  takeFinalRecognitionSegments,
  USER_UTTERANCE_PAUSE_MS,
} from "@/lib/voice-session";

export type LiveEvent = {
  type: string;
  reason?: string;
  error?: { message?: string };
  usage?: { seconds?: number };
  finalized?: boolean;
  transcript?: string;
  role?: "user" | "assistant";
  [key: string]: unknown;
};

type LiveState = {
  status: "idle" | "connecting" | "connected" | "stopping" | "closed";
  error: string | null;
  hasConnected: boolean;
  finalized: boolean | null;
  muted: boolean;
  playbackBlocked: boolean;
  microphoneLost: boolean;
};

const initialState: LiveState = {
  status: "idle",
  error: null,
  hasConnected: false,
  finalized: null,
  muted: false,
  playbackBlocked: false,
  microphoneLost: false,
};

type Message = { role: "user" | "assistant"; text: string };

type SpeechRecognitionInstance = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: any) => void) | null;
  onerror: ((event: any) => void) | null;
  onend: (() => void) | null;
};

type WakeLockSentinelLike = {
  release: () => Promise<void>;
  addEventListener?: (type: "release", listener: () => void) => void;
};

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionInstance) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, any>;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function pickEnglishVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis?.getVoices?.() ?? [];
  return (
    voices.find((v) => v.lang === "en-US" && /Google|Samantha|Microsoft Aria|Natural/i.test(v.name)) ||
    voices.find((v) => v.lang === "en-US") ||
    voices.find((v) => v.lang.startsWith("en")) ||
    null
  );
}

async function requestScreenWakeLock(): Promise<WakeLockSentinelLike | null> {
  if (!canUseWakeLock()) return null;
  try {
    const wakeLock = (
      navigator as Navigator & {
        wakeLock: { request: (type: "screen") => Promise<WakeLockSentinelLike> };
      }
    ).wakeLock;
    return await wakeLock.request("screen");
  } catch {
    return null;
  }
}

export function useLiveVoice(
  options: {
    url?: string;
    onEvent?: (event: LiveEvent) => void | Promise<void>;
    getStartPayload?: () => Promise<Record<string, unknown>> | Record<string, unknown>;
    onMicrophone?: (stream: MediaStream) => void;
  } = {},
) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const controller = useRef<ReturnType<typeof createFreeVoice> | null>(null);
  const mounted = useRef(false);
  const latest = useRef(options);
  const wakeLock = useRef<WakeLockSentinelLike | null>(null);
  const [call, setCall] = useState(initialState);

  useEffect(() => {
    latest.current = options;
  });

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      const voice = controller.current;
      controller.current = null;
      voice?.stop();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function holdWakeLock() {
      if (!shouldHoldWakeLock(call.status) || document.visibilityState !== "visible") return;
      const sentinel = await requestScreenWakeLock();
      if (cancelled || !shouldHoldWakeLock(call.status)) {
        void sentinel?.release();
        return;
      }
      wakeLock.current = sentinel;
      sentinel?.addEventListener?.("release", () => {
        if (wakeLock.current === sentinel) wakeLock.current = null;
      });
    }

    function releaseWakeLock() {
      const sentinel = wakeLock.current;
      wakeLock.current = null;
      void sentinel?.release();
    }

    function onVisible() {
      if (document.visibilityState === "visible") void holdWakeLock();
    }

    if (shouldHoldWakeLock(call.status)) {
      void holdWakeLock();
      document.addEventListener("visibilitychange", onVisible);
      window.addEventListener("pageshow", onVisible);
    } else {
      releaseWakeLock();
    }

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onVisible);
      releaseWakeLock();
    };
  }, [call.status]);

  const start = useCallback(() => {
    if (!mounted.current || controller.current) return;

    const voice = createFreeVoice({
      chatUrl: "/api/chat",
      getStartPayload: async () => (await latest.current.getStartPayload?.()) ?? {},
      onMicrophone: (stream) => latest.current.onMicrophone?.(stream),
      onEvent(event) {
        if (!mounted.current || controller.current !== voice) return;

        if (event.type === "app.connected") {
          setCall((prev) => ({ ...prev, status: "connected", hasConnected: true, microphoneLost: false }));
        } else if (event.type === "app.stopping") {
          setCall((prev) => ({ ...prev, status: "stopping", playbackBlocked: false }));
        } else if (event.type === "app.closed") {
          controller.current = null;
          setCall((prev) => ({
            ...prev,
            status: "closed",
            muted: false,
            playbackBlocked: false,
            microphoneLost: false,
            finalized: event.finalized === true,
          }));
        } else if (event.type === "app.error") {
          setCall((prev) => ({ ...prev, error: event.error?.message ?? "Voice request failed." }));
        } else if (event.type === "app.microphone.ended") {
          setCall((prev) => ({
            ...prev,
            microphoneLost: true,
            error: event.error?.message ?? MIC_ENDED_MESSAGE,
          }));
        } else if (event.type === "app.microphone.restored") {
          setCall((prev) => ({ ...prev, microphoneLost: false, error: null }));
        }

        try {
          void Promise.resolve(latest.current.onEvent?.(event)).catch(() => {
            console.error("Live UI event handler failed");
          });
        } catch {
          console.error("Live UI event handler failed");
        }
      },
    });

    controller.current = voice;
    setCall({ ...initialState, status: "connecting" });
    void voice.start();
  }, []);

  const stop = useCallback(() => {
    controller.current?.stop();
  }, []);

  const setMuted = useCallback((muted: boolean) => {
    if (controller.current?.setMuted(muted)) {
      setCall((prev) => ({ ...prev, muted }));
    }
  }, []);

  const resumePlayback = useCallback(() => {
    void controller.current?.resumePlayback();
  }, []);

  const reconnectMicrophone = useCallback(() => {
    void controller.current?.reconnectMicrophone();
  }, []);

  return { ...call, audioRef, start, stop, setMuted, resumePlayback, reconnectMicrophone };
}

type FreeVoiceOptions = {
  chatUrl: string;
  onEvent: (event: LiveEvent) => void;
  getStartPayload: () => Promise<Record<string, unknown>>;
  onMicrophone: (stream: MediaStream) => void;
};

export function createFreeVoice(options: FreeVoiceOptions) {
  let state: "idle" | "starting" | "active" | "stopping" | "closed" = "idle";
  let muted = false;
  let speaking = false;
  let busy = false;
  let askInFlight = false;
  let startedAt = 0;
  let microphone: MediaStream | undefined;
  let recognition: SpeechRecognitionInstance | null = null;
  let recognitionGeneration = 0;
  let topic = "";
  let difficulty: Difficulty = "medium";
  let register: Register = "neutral";
  let speakMode: SpeakMode = "english";
  let resumeTimer: ReturnType<typeof setTimeout> | null = null;
  let flagSafetyTimer: ReturnType<typeof setTimeout> | null = null;
  let resumeRecovery = false;
  let utteranceParts: string[] = [];
  let lastInterimTranscript = "";
  let utteranceFlushTimer: ReturnType<typeof setTimeout> | null = null;
  const history: Message[] = [];

  function clearUtteranceFlushTimer() {
    if (utteranceFlushTimer) {
      clearTimeout(utteranceFlushTimer);
      utteranceFlushTimer = null;
    }
  }

  function resetUtteranceBuffer() {
    clearUtteranceFlushTimer();
    utteranceParts = [];
    lastInterimTranscript = "";
  }

  function clearTimers() {
    if (resumeTimer) {
      clearTimeout(resumeTimer);
      resumeTimer = null;
    }
    if (flagSafetyTimer) {
      clearTimeout(flagSafetyTimer);
      flagSafetyTimer = null;
    }
    resetUtteranceBuffer();
  }

  function scheduleListening(delayMs = RECOGNITION_RESTART_MS) {
    setTimeout(startListening, delayMs);
  }

  function scheduleUtteranceFlush() {
    if (state !== "active" || muted || speaking || busy) return;
    clearUtteranceFlushTimer();
    utteranceFlushTimer = setTimeout(() => {
      utteranceFlushTimer = null;
      if (state !== "active" || muted || speaking || busy) {
        if (utteranceParts.length) scheduleUtteranceFlush();
        return;
      }
      if (!mergeUtteranceBuffer(utteranceParts) && lastInterimTranscript.trim()) {
        utteranceParts.push(lastInterimTranscript.trim());
        lastInterimTranscript = "";
      }
      const text = mergeUtteranceBuffer(utteranceParts);
      if (!text) return;
      if (!shouldSendUtteranceToSam(text, speakMode)) {
        scheduleListening();
        return;
      }
      utteranceParts = [];
      lastInterimTranscript = "";
      try {
        recognition?.stop();
      } catch {
        // ignore
      }
      void askSam(text);
    }, USER_UTTERANCE_PAUSE_MS);
  }

  function handleRecognitionResult(event: any) {
    const rawResults = event?.results;
    if (!rawResults?.length) return;
    const segments = [];
    for (let index = 0; index < rawResults.length; index++) {
      const result = rawResults[index];
      segments.push({
        isFinal: Boolean(result?.isFinal),
        transcript: String(result?.[0]?.transcript ?? ""),
      });
    }
    const resultIndex = typeof event?.resultIndex === "number" ? event.resultIndex : 0;
    const { finals } = takeFinalRecognitionSegments(segments, resultIndex);
    const interim = latestInterimTranscript(segments, resultIndex);
    if (interim) lastInterimTranscript = interim;
    if (finals.length) utteranceParts.push(...finals);
    if (finals.length || segments.slice(resultIndex).some((segment) => !segment.isFinal && segment.transcript.trim())) {
      scheduleUtteranceFlush();
    }
  }

  function detachLifecycle() {
    if (typeof document === "undefined") return;
    document.removeEventListener("visibilitychange", onVisibilityChange);
    window.removeEventListener("pageshow", onPageShow);
  }

  function attachLifecycle() {
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pageshow", onPageShow);
  }

  function release() {
    if (state === "closed") return;
    state = "closed";
    clearTimers();
    detachLifecycle();
    window.speechSynthesis?.cancel?.();
    try {
      recognition?.abort();
    } catch {
      // ignore
    }
    recognition = null;
    microphone?.getTracks().forEach((track) => {
      track.onended = null;
      track.stop();
    });
    const seconds = startedAt > 0 ? Math.max(0, Math.round((Date.now() - startedAt) / 1000)) : 0;
    options.onEvent({ type: "session.closed", usage: { seconds }, finalized: true });
    options.onEvent({ type: "app.closed", finalized: true });
  }

  function stop() {
    if (state === "stopping" || state === "closed") return;
    state = "stopping";
    options.onEvent({ type: "app.stopping" });
    release();
  }

  function setMuted(value: boolean) {
    if (state !== "starting" && state !== "active") return false;
    muted = value;
    microphone?.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
    if (muted) {
      try {
        recognition?.stop();
      } catch {
        // ignore
      }
    } else if (!speaking && !busy) {
      startListening();
    }
    return true;
  }

  async function resumePlayback() {
    window.speechSynthesis?.resume?.();
  }

  function startListening() {
    if (state !== "active" || muted || speaking || busy || !recognition) return;
    if (microphoneNeedsRestart(microphone)) return;
    try {
      recognition.start();
    } catch {
      // recognition might already be running
    }
  }

  function watchMicrophone(stream: MediaStream) {
    for (const track of stream.getAudioTracks()) {
      track.onended = () => {
        if (state !== "active") return;
        if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
        try {
          recognition?.stop();
        } catch {
          // ignore
        }
        options.onEvent({
          type: "app.microphone.ended",
          error: { message: MIC_ENDED_MESSAGE },
        });
      };
    }
  }

  async function ensureMicrophone(force = false): Promise<boolean> {
    if (!force && !microphoneNeedsRestart(microphone)) {
      microphone?.getAudioTracks().forEach((track) => {
        track.enabled = !muted;
      });
      return true;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      if (state !== "starting" && state !== "active") {
        stream.getTracks().forEach((track) => track.stop());
        return false;
      }
      microphone?.getTracks().forEach((track) => {
        track.onended = null;
        track.stop();
      });
      microphone = stream;
      watchMicrophone(stream);
      stream.getAudioTracks().forEach((track) => {
        track.enabled = !muted;
      });
      options.onMicrophone(stream);
      options.onEvent({ type: "app.microphone.restored" });
      return true;
    } catch {
      options.onEvent({
        type: "app.microphone.ended",
        error: { message: MIC_RECONNECT_FAILED_MESSAGE },
      });
      return false;
    }
  }

  function bindRecognition() {
    const SpeechRecognitionCtor = getSpeechRecognitionCtor();
    if (!SpeechRecognitionCtor) return false;

    const generation = ++recognitionGeneration;
    resetUtteranceBuffer();
    try {
      recognition?.abort();
    } catch {
      // ignore
    }

    const next = new SpeechRecognitionCtor();
    next.lang = recognitionLang(speakMode);
    next.continuous = true;
    next.interimResults = true;

    next.onresult = (event: any) => {
      if (generation !== recognitionGeneration) return;
      handleRecognitionResult(event);
    };

    next.onerror = (event: any) => {
      if (generation !== recognitionGeneration) return;
      if (event?.error === "no-speech" || event?.error === "aborted") return;
      if (event?.error === "not-allowed") {
        options.onEvent({
          type: "app.error",
          error: { message: "Permissão de microfone negada." },
        });
        stop();
      }
    };

    next.onend = () => {
      if (generation !== recognitionGeneration) return;
      if (state === "active" && !muted && !speaking && !busy) {
        scheduleListening();
      }
    };

    recognition = next;
    return true;
  }

  function recoverFlags() {
    if (speechLooksIdle(window.speechSynthesis)) {
      speaking = false;
    }
  }

  function armFlagSafety() {
    if (flagSafetyTimer) clearTimeout(flagSafetyTimer);
    flagSafetyTimer = setTimeout(() => {
      flagSafetyTimer = null;
      if (state !== "active") return;
      const synth = window.speechSynthesis;
      if (resumeRecovery && speaking) {
        try {
          synth?.cancel?.();
        } catch {
          // ignore
        }
        speaking = false;
      } else if (speechLooksIdle(synth)) {
        speaking = false;
      }
      if (!askInFlight && (resumeRecovery || !speaking)) {
        busy = false;
      }
      resumeRecovery = false;
      if (!muted && !speaking && !busy) {
        startListening();
      }
    }, FLAG_SAFETY_TIMEOUT_MS);
  }

  async function resumeFromBackground() {
    if (!shouldResumeVoiceCall(document.visibilityState, state === "active")) return;

    window.speechSynthesis?.resume?.();
    resumeRecovery = true;
    recoverFlags();

    const micOk = await ensureMicrophone();
    if (state !== "active") return;
    bindRecognition();
    armFlagSafety();
    if (micOk && !muted && !speaking && !busy) {
      startListening();
    }
  }

  function scheduleResume() {
    if (resumeTimer) clearTimeout(resumeTimer);
    resumeTimer = setTimeout(() => {
      resumeTimer = null;
      void resumeFromBackground();
    }, RESUME_DEBOUNCE_MS);
  }

  function onVisibilityChange() {
    if (state !== "active") return;
    if (document.visibilityState === "hidden") {
      try {
        recognition?.stop();
      } catch {
        // ignore
      }
      return;
    }
    scheduleResume();
  }

  function onPageShow() {
    if (state !== "active") return;
    scheduleResume();
  }

  async function reconnectMicrophone() {
    if (state !== "active") return false;
    const micOk = await ensureMicrophone(true);
    if (!micOk || state !== "active") return false;
    bindRecognition();
    recoverFlags();
    if (!muted && !speaking && !busy) startListening();
    return true;
  }

  function speak(text: string): Promise<void> {
    return new Promise((resolve) => {
      if (state !== "active" || !window.speechSynthesis) return resolve();
      speaking = true;
      resetUtteranceBuffer();
      try {
        recognition?.stop();
      } catch {
        // ignore
      }
      window.speechSynthesis.cancel();

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "en-US";
      utterance.rate = 0.98;
      const voice = pickEnglishVoice();
      if (voice) utterance.voice = voice;

      utterance.onend = () => {
        speaking = false;
        resolve();
      };
      utterance.onerror = () => {
        speaking = false;
        resolve();
      };

      window.speechSynthesis.speak(utterance);
    });
  }

  async function askSam(userText?: string) {
    if (state !== "active" || busy) return;
    busy = true;
    askInFlight = true;
    resetUtteranceBuffer();

    if (userText) {
      history.push({ role: "user", text: userText });
      options.onEvent({ type: "conversation.item.completed", role: "user", transcript: userText });
    }

    try {
      const response = await fetchWithTimeout(
        options.chatUrl,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: history, topic, difficulty, register, speakMode }),
        },
        ASK_SAM_TIMEOUT_MS,
      );

      const raw = await response.text();
      let data: { reply?: string; error?: string };
      try {
        data = JSON.parse(raw) as { reply?: string; error?: string };
      } catch {
        throw new Error(
          raw.trim().slice(0, 240) || `Falha ao contactar o servidor de voz (${response.status}).`,
        );
      }
      if (!response.ok) {
        throw new Error(data.error || "Failed to reach AI service");
      }

      const reply = data.reply?.trim();
      if (!reply) {
        throw new Error(data.error || "Failed to reach AI service");
      }
      history.push({ role: "assistant", text: reply });
      options.onEvent({ type: "conversation.item.completed", role: "assistant", transcript: reply });

      askInFlight = false;
      await speak(reply);
    } catch (err) {
      options.onEvent({
        type: "app.error",
        error: { message: err instanceof Error ? err.message : "Voice reply failed." },
      });
    } finally {
      askInFlight = false;
      busy = false;
      if (state === "active" && !muted) {
        scheduleListening(LISTEN_AFTER_SAM_MS);
      }
    }
  }

  async function start() {
    if (state !== "idle") return;
    state = "starting";

    const SpeechRecognitionCtor = getSpeechRecognitionCtor();
    if (!SpeechRecognitionCtor) {
      options.onEvent({
        type: "app.error",
        error: { message: "Seu navegador não suporta reconhecimento de voz. Use o Chrome ou Edge." },
      });
      return release();
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      microphone = stream;
      if (state !== "starting") {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      watchMicrophone(stream);
      options.onMicrophone(stream);

      const extra = await options.getStartPayload();
      topic =
        typeof extra.topic === "string"
          ? extra.topic
          : typeof extra.topicTitle === "string"
            ? extra.topicTitle
            : "";
      difficulty = isDifficulty(extra.difficulty) ? extra.difficulty : "medium";
      register = isRegister(extra.register) ? extra.register : "neutral";
      speakMode = isSpeakMode(extra.speakMode) ? extra.speakMode : "english";

      if (!bindRecognition()) {
        options.onEvent({
          type: "app.error",
          error: { message: "Seu navegador não suporta reconhecimento de voz. Use o Chrome ou Edge." },
        });
        return release();
      }

      state = "active";
      startedAt = Date.now();
      attachLifecycle();
      options.onEvent({ type: "app.connected" });

      // Primeira fala do Sam
      void askSam();
    } catch (error) {
      options.onEvent({
        type: "app.error",
        error: { message: error instanceof Error ? error.message : "Microphone startup failed" },
      });
      release();
    }
  }

  return { start, stop, setMuted, resumePlayback, reconnectMicrophone };
}
