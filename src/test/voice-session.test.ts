import { afterEach, describe, expect, it, vi } from "vitest";

import { createFreeVoice } from "@/hooks/use-live-voice";
import {
  ASK_SAM_TIMEOUT_MESSAGE,
  ASK_SAM_TIMEOUT_MS,
  canUseWakeLock,
  fetchWithTimeout,
  mergeUtteranceBuffer,
  microphoneNeedsRestart,
  takeFinalRecognitionSegments,
  shouldHoldWakeLock,
  shouldResumeVoiceCall,
  shouldSendUtteranceToSam,
  speechLooksIdle,
} from "@/lib/voice-session";

describe("voice session rules", () => {
  it("merges finalized speech segments once and ignores interim noise until flush", () => {
    const first = takeFinalRecognitionSegments(
      [
        { isFinal: true, transcript: "First I" },
        { isFinal: false, transcript: "wake up" },
      ],
      0,
    );
    expect(first.finals).toEqual(["First I"]);
    expect(first.hasInterim).toBe(true);

    const second = takeFinalRecognitionSegments(
      [
        { isFinal: true, transcript: "First I" },
        { isFinal: true, transcript: "wake up early" },
      ],
      1,
    );
    expect(second.finals).toEqual(["wake up early"]);
    expect(mergeUtteranceBuffer(["First I", "wake up early"])).toBe("First I wake up early");
  });

  it("drops tiny junk fragments but still accepts short real replies", () => {
    expect(shouldSendUtteranceToSam("2007 years", "english")).toBe(false);
    expect(shouldSendUtteranceToSam("I wake up at seven", "english")).toBe(true);
    expect(shouldSendUtteranceToSam("yes", "english")).toBe(true);
    expect(shouldSendUtteranceToSam("sim", "portuguese")).toBe(true);
    expect(shouldSendUtteranceToSam("eu acordo cedo", "portuguese")).toBe(true);
    expect(shouldSendUtteranceToSam("oi", "portuguese")).toBe(false);
  });
  it("treats a missing or ended microphone as needing a restart", () => {
    expect(microphoneNeedsRestart(null)).toBe(true);
    expect(microphoneNeedsRestart({ getAudioTracks: () => [] })).toBe(true);
    expect(microphoneNeedsRestart({ getAudioTracks: () => [{ readyState: "ended" }] })).toBe(true);
    expect(microphoneNeedsRestart({ getAudioTracks: () => [{ readyState: "live" }] })).toBe(false);
  });

  it("resumes the call only when the page is visible and the session is active", () => {
    expect(shouldResumeVoiceCall("visible", true)).toBe(true);
    expect(shouldResumeVoiceCall("hidden", true)).toBe(false);
    expect(shouldResumeVoiceCall("visible", false)).toBe(false);
  });

  it("holds the screen wake lock only while the call is connected", () => {
    expect(shouldHoldWakeLock("connected")).toBe(true);
    expect(shouldHoldWakeLock("connecting")).toBe(false);
    expect(shouldHoldWakeLock("closed")).toBe(false);
  });

  it("detects wake lock support and idle speech synthesis", () => {
    expect(canUseWakeLock({ wakeLock: { request: async () => undefined } })).toBe(true);
    expect(canUseWakeLock({})).toBe(false);
    expect(speechLooksIdle({ speaking: false, pending: false })).toBe(true);
    expect(speechLooksIdle({ speaking: true, pending: false })).toBe(false);
  });

  it("aborts a hung Sam request so the call cannot stay busy forever", async () => {
    vi.useFakeTimers();
    const hung = fetchWithTimeout(
      "/api/chat",
      { method: "POST" },
      ASK_SAM_TIMEOUT_MS,
      (_input, init) =>
        new Promise((_, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
          });
        }),
    );
    const assertion = expect(hung).rejects.toThrow(ASK_SAM_TIMEOUT_MESSAGE);
    await vi.advanceTimersByTimeAsync(ASK_SAM_TIMEOUT_MS);
    await assertion;
    vi.useRealTimers();
  });
});

type FakeTrack = {
  kind: string;
  enabled: boolean;
  readyState: "live" | "ended";
  onended: (() => void) | null;
  stop: () => void;
};

function fakeStream() {
  const track: FakeTrack = {
    kind: "audio",
    enabled: true,
    readyState: "live",
    onended: null,
    stop() {
      this.readyState = "ended";
    },
  };
  return {
    track,
    stream: {
      getTracks: () => [track],
      getAudioTracks: () => [track],
      clone() {
        return this;
      },
    } as unknown as MediaStream,
  };
}

class FakeRecognition {
  static instances: FakeRecognition[] = [];
  lang = "";
  continuous = false;
  interimResults = false;
  start = vi.fn();
  stop = vi.fn(() => {
    this.onend?.();
  });
  abort = vi.fn();
  onresult: ((event: unknown) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  onend: (() => void) | null = null;

  constructor() {
    FakeRecognition.instances.push(this);
  }
}

describe("createFreeVoice background recovery", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    FakeRecognition.instances = [];
  });

  async function startCall() {
    const mic = fakeStream();
    const getUserMedia = vi.fn(async () => mic.stream);
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia },
    });
    vi.stubGlobal("SpeechRecognition", FakeRecognition);
    vi.stubGlobal("webkitSpeechRecognition", FakeRecognition);
    vi.stubGlobal("speechSynthesis", {
      cancel: vi.fn(),
      resume: vi.fn(),
      speak: vi.fn((utterance: SpeechSynthesisUtterance) => {
        utterance.onend?.(new Event("end") as SpeechSynthesisEvent);
      }),
      getVoices: () => [],
      speaking: false,
      pending: false,
      paused: false,
    });
    vi.stubGlobal(
      "SpeechSynthesisUtterance",
      class {
        lang = "";
        rate = 1;
        voice = null;
        onend: ((event: Event) => void) | null = null;
        onerror: ((event: Event) => void) | null = null;
        constructor(public text: string) {}
      },
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ reply: "Tell me more." }), { status: 200 })),
    );

    const events: string[] = [];
    const voice = createFreeVoice({
      chatUrl: "/api/chat",
      getStartPayload: async () => ({ topic: "Rain", difficulty: "medium", register: "neutral" }),
      onMicrophone: () => undefined,
      onEvent: (event) => {
        events.push(event.type);
      },
    });

    await voice.start();
    await vi.waitFor(() => {
      expect(events).toContain("app.connected");
    });
    return { voice, mic, getUserMedia, events };
  }

  it("recreates recognition and starts listening after the page becomes visible again", async () => {
    const { voice } = await startCall();
    const first = FakeRecognition.instances[0];
    expect(first).toBeTruthy();

    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
    expect(first?.stop).toHaveBeenCalled();

    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    document.dispatchEvent(new Event("visibilitychange"));

    await vi.waitFor(() => {
      expect(FakeRecognition.instances.length).toBeGreaterThan(1);
    });
    const latest = FakeRecognition.instances.at(-1);
    await vi.waitFor(() => {
      expect(latest?.start).toHaveBeenCalled();
    });
    voice.stop();
  });

  it("asks for the microphone again when tracks ended in the background", async () => {
    const { voice, mic, getUserMedia } = await startCall();
    mic.track.readyState = "ended";

    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    window.dispatchEvent(new Event("pageshow"));

    await vi.waitFor(() => {
      expect(getUserMedia.mock.calls.length).toBeGreaterThan(1);
    });
    voice.stop();
  });

  it("listens in Brazilian Portuguese when the learner chose to speak Portuguese", async () => {
    const mic = fakeStream();
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia: vi.fn(async () => mic.stream) },
    });
    vi.stubGlobal("SpeechRecognition", FakeRecognition);
    vi.stubGlobal("webkitSpeechRecognition", FakeRecognition);
    vi.stubGlobal("speechSynthesis", {
      cancel: vi.fn(),
      resume: vi.fn(),
      speak: vi.fn((utterance: SpeechSynthesisUtterance) => {
        utterance.onend?.(new Event("end") as SpeechSynthesisEvent);
      }),
      getVoices: () => [],
      speaking: false,
      pending: false,
      paused: false,
    });
    vi.stubGlobal(
      "SpeechSynthesisUtterance",
      class {
        lang = "";
        rate = 1;
        voice = null;
        onend: ((event: Event) => void) | null = null;
        onerror: ((event: Event) => void) | null = null;
        constructor(public text: string) {}
      },
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ reply: "Tell me more." }), { status: 200 })),
    );

    const events: string[] = [];
    const voice = createFreeVoice({
      chatUrl: "/api/chat",
      getStartPayload: async () => ({
        topic: "Rain",
        difficulty: "medium",
        register: "neutral",
        speakMode: "portuguese",
      }),
      onMicrophone: () => undefined,
      onEvent: (event) => {
        events.push(event.type);
      },
    });

    await voice.start();
    await vi.waitFor(() => {
      expect(events).toContain("app.connected");
    });
    expect(FakeRecognition.instances[0]?.lang).toBe("pt-BR");
    voice.stop();
  });

  it("warns when the microphone track ends while the call is on screen", async () => {
    const { voice, mic, events } = await startCall();
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    mic.track.readyState = "ended";
    mic.track.onended?.();
    expect(events).toContain("app.microphone.ended");
    voice.stop();
  });
});
