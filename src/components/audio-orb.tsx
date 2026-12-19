import { useEffect, useRef, type RefObject } from "react";

type Props = {
  micStream: MediaStream | null;
  audioRef: RefObject<HTMLAudioElement | null>;
  live: boolean;
  onSpeakerChange?: (speaker: "ai" | "user" | "none") => void;
};

function level(analyser: AnalyserNode | undefined, buffer: Uint8Array<ArrayBuffer>) {
  if (!analyser) return 0;
  analyser.getByteFrequencyData(buffer);
  let total = 0;
  for (let index = 2; index < 40; index++) total += buffer[index] ?? 0;
  return Math.min(1, total / 38 / 150);
}

/** Circular sound wave: the outer bars follow the AI's voice, the core follows the learner's microphone. */
export function AudioOrb({ micStream, audioRef, live, onSpeakerChange }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const speakerCallback = useRef(onSpeakerChange);
  useEffect(() => {
    speakerCallback.current = onSpeakerChange;
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const styles = getComputedStyle(document.documentElement);
    const primary = styles.getPropertyValue("--primary").trim();
    const glow = styles.getPropertyValue("--primary-glow").trim();
    const soft = styles.getPropertyValue("--ink-muted").trim();

    let audioContext: AudioContext | undefined;
    let micAnalyser: AnalyserNode | undefined;
    let aiAnalyser: AnalyserNode | undefined;
    let aiStream: MediaStream | undefined;
    const buffer = new Uint8Array(new ArrayBuffer(128));
    const bars = Array.from({ length: 72 }, () => 0);
    let micSmooth = 0;
    let aiSmooth = 0;
    let speaker: "ai" | "user" | "none" = "none";
    let frame = 0;
    let tick = 0;

    function analyserFor(stream: MediaStream) {
      audioContext ??= new AudioContext();
      void audioContext.resume();
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.75;
      audioContext.createMediaStreamSource(stream).connect(analyser);
      return analyser;
    }

    function resumeMeter() {
      if (document.visibilityState === "visible") void audioContext?.resume();
    }

    document.addEventListener("visibilitychange", resumeMeter);
    window.addEventListener("pageshow", resumeMeter);

    function draw() {
      frame = requestAnimationFrame(draw);
      tick++;
      if (!canvas || !context) return;
      try {
        if (live && micStream && !micAnalyser) micAnalyser = analyserFor(micStream);
        const remote = audioRef.current?.srcObject;
        if (live && remote instanceof MediaStream && remote !== aiStream) {
          aiStream = remote;
          aiAnalyser = analyserFor(remote);
        }
      } catch {
        // Level meters are decoration: the call works without them.
      }
      const mic = live ? level(micAnalyser, buffer) : 0;
      const ai = live ? level(aiAnalyser, buffer) : 0;
      micSmooth += (mic - micSmooth) * 0.25;
      aiSmooth += (ai - aiSmooth) * 0.25;
      const next = aiSmooth > 0.08 ? "ai" : micSmooth > 0.1 ? "user" : "none";
      if (next !== speaker && tick % 6 === 0) {
        speaker = next;
        speakerCallback.current?.(speaker);
      }

      const size = canvas.clientWidth;
      const ratio = window.devicePixelRatio || 1;
      if (canvas.width !== size * ratio) {
        canvas.width = size * ratio;
        canvas.height = size * ratio;
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, size, size);
      const center = size / 2;
      const core = size * 0.2 * (1 + micSmooth * 0.35);
      const idle = live ? 0.04 + Math.sin(tick / 30) * 0.02 : 0.02;

      context.lineCap = "round";
      context.lineWidth = Math.max(2, size / 110);
      for (let index = 0; index < bars.length; index++) {
        const wobble = 0.55 + 0.45 * Math.sin(index * 0.9 + tick / 9) * Math.sin(index * 0.37 - tick / 14);
        const target = idle + aiSmooth * wobble;
        bars[index] = (bars[index] ?? 0) + (target - (bars[index] ?? 0)) * 0.3;
        const angle = (index / bars.length) * Math.PI * 2;
        const inner = size * 0.3;
        const outer = inner + size * 0.17 * (bars[index] ?? 0) + 2;
        context.strokeStyle = aiSmooth > 0.05 ? glow : soft;
        context.globalAlpha = aiSmooth > 0.05 ? 0.95 : 0.45;
        context.beginPath();
        context.moveTo(center + Math.cos(angle) * inner, center + Math.sin(angle) * inner);
        context.lineTo(center + Math.cos(angle) * outer, center + Math.sin(angle) * outer);
        context.stroke();
      }
      context.globalAlpha = 1;
      const gradient = context.createRadialGradient(center - core * 0.3, center - core * 0.3, core * 0.1, center, center, core);
      gradient.addColorStop(0, glow);
      gradient.addColorStop(1, primary);
      context.fillStyle = gradient;
      context.shadowColor = primary;
      context.shadowBlur = size * 0.08 * (0.6 + micSmooth);
      context.beginPath();
      context.arc(center, center, core, 0, Math.PI * 2);
      context.fill();
      context.shadowBlur = 0;
    }
    draw();
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", resumeMeter);
      window.removeEventListener("pageshow", resumeMeter);
      void audioContext?.close();
    };
  }, [micStream, audioRef, live]);

  return <canvas ref={canvasRef} aria-hidden="true" className="aspect-square w-full max-w-[22rem]" />;
}
