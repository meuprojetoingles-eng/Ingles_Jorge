import { useCallback, useEffect, useRef, useState } from "react";

import { isRegister, type Register } from "@/lib/register";
import { isDifficulty, type Difficulty } from "@/lib/topics";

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
};

const initialState: LiveState = {
  status: "idle",
  error: null,
  hasConnected: false,
  finalized: null,
  muted: false,
  playbackBlocked: false,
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

  const start = useCallback(() => {
    if (!mounted.current || controller.current) return;

    const voice = createFreeVoice({
      chatUrl: "/api/chat",
      getStartPayload: async () => (await latest.current.getStartPayload?.()) ?? {},
      onMicrophone: (stream) => latest.current.onMicrophone?.(stream),
      onEvent(event) {
        if (!mounted.current || controller.current !== voice) return;

        if (event.type === "app.connected") {
          setCall((prev) => ({ ...prev, status: "connected", hasConnected: true }));
        } else if (event.type === "app.stopping") {
          setCall((prev) => ({ ...prev, status: "stopping", playbackBlocked: false }));
        } else if (event.type === "app.closed") {
          controller.current = null;
          setCall((prev) => ({
            ...prev,
            status: "closed",
            muted: false,
            playbackBlocked: false,
            finalized: event.finalized === true,
          }));
        } else if (event.type === "app.error") {
          setCall((prev) => ({ ...prev, error: event.error?.message ?? "Voice request failed." }));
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

  return { ...call, audioRef, start, stop, setMuted, resumePlayback };
}

type FreeVoiceOptions = {
  chatUrl: string;
  onEvent: (event: LiveEvent) => void;
  getStartPayload: () => Promise<Record<string, unknown>>;
  onMicrophone: (stream: MediaStream) => void;
};

function createFreeVoice(options: FreeVoiceOptions) {
  let state: "idle" | "starting" | "active" | "stopping" | "closed" = "idle";
  let muted = false;
  let speaking = false;
  let busy = false;
  let startedAt = 0;
  let microphone: MediaStream | undefined;
  let recognition: SpeechRecognitionInstance | null = null;
  let topic = "";
  let difficulty: Difficulty = "medium";
  let register: Register = "neutral";
  const history: Message[] = [];

  function release() {
    if (state === "closed") return;
    state = "closed";
    window.speechSynthesis?.cancel?.();
    try {
      recognition?.abort();
    } catch {
      // ignore
    }
    recognition = null;
    microphone?.getTracks().forEach((track) => track.stop());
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
    try {
      recognition.start();
    } catch {
      // recognition might already be running
    }
  }

  function speak(text: string): Promise<void> {
    return new Promise((resolve) => {
      if (state !== "active" || !window.speechSynthesis) return resolve();
      speaking = true;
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

    if (userText) {
      history.push({ role: "user", text: userText });
      options.onEvent({ type: "conversation.item.completed", role: "user", transcript: userText });
    }

    try {
      const response = await fetch(options.chatUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history, topic, difficulty, register }),
      });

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

      const reply: string = data.reply;
      history.push({ role: "assistant", text: reply });
      options.onEvent({ type: "conversation.item.completed", role: "assistant", transcript: reply });

      await speak(reply);
    } catch (err) {
      options.onEvent({
        type: "app.error",
        error: { message: err instanceof Error ? err.message : "Voice reply failed." },
      });
    } finally {
      busy = false;
      if (state === "active" && !muted) {
        startListening();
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

      recognition = new SpeechRecognitionCtor();
      recognition.lang = "en-US";
      recognition.continuous = false;
      recognition.interimResults = false;

      recognition.onresult = (event: any) => {
        const transcript = event?.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          void askSam(transcript);
        }
      };

      recognition.onerror = (event: any) => {
        if (event?.error === "no-speech" || event?.error === "aborted") return;
        if (event?.error === "not-allowed") {
          options.onEvent({
            type: "app.error",
            error: { message: "Permissão de microfone negada." },
          });
          stop();
        }
      };

      recognition.onend = () => {
        if (state === "active" && !muted && !speaking && !busy) {
          setTimeout(startListening, 250);
        }
      };

      state = "active";
      startedAt = Date.now();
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

  return { start, stop, setMuted, resumePlayback };
}