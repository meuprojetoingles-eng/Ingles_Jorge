import { useEffect, useRef, useState } from "react";
import { Mic, Play, Square, Turtle, Volume2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { compareShadowing } from "@/lib/shadowing";
import { speak } from "@/lib/speech";

const MAX_RECORDING_MS = 20_000;

type RecognitionEvent = { results: ArrayLike<ArrayLike<{ transcript: string }>> };
type Recognizer = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type RecognizerWindow = { SpeechRecognition?: new () => Recognizer; webkitSpeechRecognition?: new () => Recognizer };

/** Only one sentence records at a time: starting another one ends the recording in progress. */
let stopActiveRecording: (() => void) | null = null;

export function ShadowingPractice({ sentence }: { sentence: string }) {
  const [recording, setRecording] = useState(false);
  const [recordingUrl, setRecordingUrl] = useState<string | null>(null);
  const [spoken, setSpoken] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const urlRef = useRef<string | null>(null);
  const playerRef = useRef<HTMLAudioElement | null>(null);

  useEffect(
    () => () => {
      stopRef.current?.();
      playerRef.current?.pause();
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );

  async function start() {
    stopActiveRecording?.();
    window.speechSynthesis.cancel();
    playerRef.current?.pause();
    setError(null);

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError("Libere o microfone no navegador para gravar a sua repetição.");
      return;
    }

    const recorder = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    recorder.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = chunks.length > 0 ? URL.createObjectURL(new Blob(chunks, { type: recorder.mimeType })) : null;
      setRecordingUrl(urlRef.current);
      setAttempted(true);
    };

    const scope = window as unknown as RecognizerWindow;
    const RecognizerClass = scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
    let recognizer: Recognizer | null = null;
    if (RecognizerClass) {
      recognizer = new RecognizerClass();
      recognizer.lang = "en-US";
      recognizer.continuous = true;
      recognizer.interimResults = true;
      recognizer.onresult = (event) => {
        setSpoken(
          Array.from(event.results)
            .map((result) => result[0]?.transcript ?? "")
            .join(" "),
        );
      };
      recognizer.onerror = () => {};
      try {
        recognizer.start();
      } catch {
        recognizer = null;
      }
    }

    let stopped = false;
    const stop = () => {
      if (stopped) return;
      stopped = true;
      window.clearTimeout(timer);
      try {
        recognizer?.stop();
      } catch {
        // The recognizer had already ended on its own.
      }
      if (recorder.state !== "inactive") recorder.stop();
      if (stopActiveRecording === stop) stopActiveRecording = null;
      stopRef.current = null;
      setRecording(false);
    };
    const timer = window.setTimeout(stop, MAX_RECORDING_MS);

    setSpoken("");
    setAttempted(false);
    setRecordingUrl(null);
    recorder.start();
    stopRef.current = stop;
    stopActiveRecording = stop;
    setRecording(true);
  }

  function playMine() {
    if (!recordingUrl) return;
    window.speechSynthesis.cancel();
    playerRef.current?.pause();
    const player = new Audio(recordingUrl);
    playerRef.current = player;
    void player.play();
  }

  const result = spoken.trim() ? compareShadowing(sentence, spoken) : null;

  return (
    <div className="mt-4 rounded-2xl bg-secondary p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Shadowing · ouça, repita e compare</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={() => speak(sentence)}>
          <Volume2 />
          Ouvir nativo
        </Button>
        <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={() => speak(sentence, 0.7)}>
          <Turtle />
          Devagar
        </Button>
        {recording ? (
          <Button type="button" variant="destructive" size="sm" className="rounded-full" onClick={() => stopRef.current?.()}>
            <Square />
            Parar
          </Button>
        ) : (
          <Button type="button" size="sm" className="rounded-full" onClick={() => void start()}>
            <Mic />
            {attempted ? "Gravar de novo" : "Gravar minha voz"}
          </Button>
        )}
        {recordingUrl && !recording && (
          <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={playMine}>
            <Play />
            Ouvir minha voz
          </Button>
        )}
      </div>

      <div aria-live="polite">
        {recording && <p className="mt-3 text-sm text-muted-foreground">Gravando… repita a frase em voz alta e toque em Parar.</p>}
        {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
        {result && (
          <div className="mt-3">
            <p className="font-display text-lg leading-relaxed">
              {result.words.map((word, index) => (
                <span
                  key={index}
                  className={word.said ? "font-medium text-success" : "text-warning underline decoration-dotted underline-offset-4"}
                >
                  {word.text}{" "}
                </span>
              ))}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {result.said} de {result.total} palavras reconhecidas
              {!recording && result.said < result.total && " · as sublinhadas não ficaram claras, tente de novo."}
              {!recording && result.said === result.total && " · frase completa!"}
            </p>
          </div>
        )}
        {attempted && !recording && !result && (
          <p className="mt-3 text-sm text-muted-foreground">
            Não deu para conferir as palavras desta vez. Ouça a sua gravação e compare com a do nativo.
          </p>
        )}
      </div>
    </div>
  );
}
