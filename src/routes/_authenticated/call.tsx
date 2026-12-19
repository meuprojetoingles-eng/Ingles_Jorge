import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, Captions, CaptionsOff, Loader2, Mic, MicOff, PhoneOff, RefreshCw, Sparkles, Volume2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";

import { AudioOrb } from "@/components/audio-orb";
import { Button } from "@/components/ui/button";
import { useLiveVoice, type LiveEvent } from "@/hooks/use-live-voice";
import { supabase } from "@/integrations/supabase/client";
import { formatDuration } from "@/lib/queries";
import { pageHead } from "@/lib/seo";
import { createSessionReport } from "@/lib/sessions.functions";
import { isRegister, registerLabel } from "@/lib/register";
import { isSpeakMode, recognitionListeningHint, speakModeLabel } from "@/lib/speak-mode";
import { categoryLabel, difficultyLabel, isDifficulty } from "@/lib/topics";
import { appendDelta, countUserWords, MIN_USER_WORDS, type Turn } from "@/lib/transcript";

export const Route = createFileRoute("/_authenticated/call")({
  validateSearch: z.object({
    topic: z.string().optional(),
    category: z.string().optional(),
    difficulty: z.string().optional(),
    register: z.string().optional(),
    speakMode: z.string().optional(),
  }),
  head: () => pageHead("Sessão de voz", "Explique o tema em voz alta para Sam, o aluno curioso."),
  component: CallPage,
});

function CallPage() {
  const search = Route.useSearch();
  const { userId } = Route.useRouteContext();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const topic = (search.topic ?? "").trim().slice(0, 120);
  const category = search.category ?? "free";
  const difficulty = isDifficulty(search.difficulty) ? search.difficulty : "medium";
  const register = isRegister(search.register) ? search.register : "neutral";
  const speakMode = isSpeakMode(search.speakMode) ? search.speakMode : "english";

  const [turns, setTurns] = useState<Turn[]>([]);
  const turnsRef = useRef<Turn[]>([]);
  const [showCaptions, setShowCaptions] = useState(false);
  const [micStream, setMicStream] = useState<MediaStream | null>(null);
  const [speaker, setSpeaker] = useState<"ai" | "user" | "none">("none");
  const [elapsed, setElapsed] = useState(0);
  const [phase, setPhase] = useState<"call" | "analyzing">("call");
  const [problem, setProblem] = useState<string | null>(null);
  const startedAt = useRef<number | null>(null);
  const duration = useRef(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const recordingStream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const uploadedPath = useRef<string | null>(null);

  const onEvent = useCallback((event: LiveEvent) => {
    if (event.type === "conversation.item.completed") {
      const role = event.role;
      const transcript = event.transcript;
      if ((role === "user" || role === "assistant") && typeof transcript === "string" && transcript.trim()) {
        turnsRef.current = [...turnsRef.current, { role, text: transcript.trim() }];
        setTurns(turnsRef.current);
      }
      return;
    }
    const role =
      event.type === "session.input_transcript.delta"
        ? "user"
        : event.type === "session.output_transcript.delta"
          ? "assistant"
          : null;
    if (!role || typeof event["delta"] !== "string") return;
    turnsRef.current = appendDelta(turnsRef.current, role, event["delta"]);
    setTurns(turnsRef.current);
  }, []);

  const onMicrophone = useCallback((stream: MediaStream) => {
    // A separate copy of the microphone feeds the level meter and the learner's own recording.
    if (recorder.current && recorder.current.state !== "inactive") {
      try {
        recorder.current.stop();
      } catch {
        // The previous recorder may already have stopped with the old track.
      }
    }
    recordingStream.current?.getTracks().forEach((track) => track.stop());

    const copy = stream.clone();
    recordingStream.current = copy;
    setMicStream(copy);
    try {
      const mediaRecorder = new MediaRecorder(copy);
      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size) chunks.current.push(event.data);
      };
      mediaRecorder.start(1000);
      recorder.current = mediaRecorder;
    } catch {
      recorder.current = null;
    }
  }, []);

  const getStartPayload = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    return { token: data.session?.access_token ?? "", topic, difficulty, register, speakMode };
  }, [topic, difficulty, register, speakMode]);

  const call = useLiveVoice({ onEvent, onMicrophone, getStartPayload });
  const connected = call.status === "connected";
  const idle = call.status === "idle" || call.status === "closed";

  useEffect(() => {
    if (!connected) return;
    startedAt.current ??= Date.now();
    const timer = setInterval(() => {
      if (startedAt.current) setElapsed(Math.round((Date.now() - startedAt.current) / 1000));
    }, 500);
    return () => clearInterval(timer);
  }, [connected]);

  // Release the recording copy of the microphone when leaving the page.
  useEffect(
    () => () => {
      if (recorder.current?.state !== "inactive") recorder.current?.stop();
      recordingStream.current?.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  const report = useServerFn(createSessionReport);
  const analyze = useMutation({
    mutationFn: async () => {
      const mediaRecorder = recorder.current;
      if (mediaRecorder && mediaRecorder.state !== "inactive") {
        await new Promise<void>((resolve) => {
          mediaRecorder.onstop = () => resolve();
          mediaRecorder.stop();
        });
      }
      recordingStream.current?.getTracks().forEach((track) => track.stop());
      if (!uploadedPath.current && chunks.current.length) {
        const type = (mediaRecorder?.mimeType || "audio/webm").split(";")[0] ?? "audio/webm";
        const blob = new Blob(chunks.current, { type });
        const path = `${userId}/${crypto.randomUUID()}.${type.includes("mp4") ? "m4a" : "webm"}`;
        if (blob.size > 1024) {
          const { error } = await supabase.storage.from("recordings").upload(path, blob, { contentType: type });
          if (!error) uploadedPath.current = path;
        }
      }
      return report({
        data: {
          topic,
          category,
          difficulty,
          register,
          speakMode,
          durationSeconds: duration.current,
          audioPath: uploadedPath.current,
          transcript: turnsRef.current,
        },
      });
    },
    onSuccess: async (result) => {
      if ("id" in result) {
        await queryClient.invalidateQueries({ queryKey: ["sessions"] });
        await queryClient.invalidateQueries({ queryKey: ["vault"] });
        void navigate({ to: "/sessions/$id", params: { id: result.id } });
        return;
      }
      setPhase("call");
      const spoken = countUserWords(turnsRef.current);
      setProblem(
        result.error === "too_short"
          ? `Você falou ${spoken} palavra${spoken === 1 ? "" : "s"} na transcrição (mínimo ${MIN_USER_WORDS}). Abra Transcrição para ver se o microfone está captando sua voz; fale frases inteiras, pause 2 segundos e tente Finish de novo.${
              speakMode === "english"
                ? " Se estiver falando em português, volte em Tópicos e escolha Falo em português."
                : " No Chrome, confira se o microfone do site está liberado."
            }`
          : result.error === "scorecard"
            ? `Não foi possível gerar o relatório com a IA.${result.detail ? ` ${result.detail}` : ""} Sua conversa continua aqui: tente Finish & See Feedback de novo em alguns segundos.`
            : result.error === "save"
              ? "Não foi possível salvar a sessão agora. Sua conversa continua aqui: tente Finish & See Feedback de novo."
              : "Não foi possível gerar o relatório agora. Sua conversa continua aqui: tente de novo.",
      );
    },
    onError: () => {
      setPhase("call");
      setProblem(
        "A conexão com o servidor caiu antes do relatório. Sua conversa continua aqui: tente Finish & See Feedback de novo.",
      );
    },
  });

  function start() {
    setProblem(null);
    turnsRef.current = [];
    setTurns([]);
    setElapsed(0);
    startedAt.current = null;
    uploadedPath.current = null;
    setMicStream(null);
    chunks.current = [];
    call.start();
  }

  function finish() {
    if (startedAt.current) duration.current = Math.round((Date.now() - startedAt.current) / 1000);
    call.stop();
    setProblem(null);
    setPhase("analyzing");
    analyze.mutate();
  }

  function toggleMute() {
    const next = !call.muted;
    call.setMuted(next);
    if (next && recorder.current?.state === "recording") recorder.current.pause();
    if (!next && recorder.current?.state === "paused") recorder.current.resume();
  }

  if (!topic) {
    return (
      <main className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="text-3xl font-semibold">Escolha um tema primeiro</h1>
        <Button asChild className="mt-6 rounded-full">
          <Link to="/topics">Ver tópicos</Link>
        </Button>
      </main>
    );
  }

  const userWords = countUserWords(turns);
  const canFinish = turns.length > 0 && (connected || idle) && phase === "call";
  const statusText =
    phase === "analyzing"
      ? "Analisando sua explicação…"
      : call.status === "connecting"
        ? "Conectando com Sam…"
        : call.status === "stopping"
          ? "Encerrando a chamada…"
          : connected
            ? call.microphoneLost
              ? "Microfone interrompido"
              : call.muted
                ? "Microfone silenciado"
                : speaker === "ai"
                  ? "Sam está falando"
                  : speaker === "user"
                    ? "Sam está ouvindo você"
                    : "Sua vez — explique com calma"
            : "Pronto quando você estiver";

  return (
    <main className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
      <Link to="/topics" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" />
        Tópicos
      </Link>

      <section className="mt-4 overflow-hidden rounded-[2rem] bg-ink text-ink-foreground shadow-soft">
        <div className="px-6 pt-8 text-center sm:px-10">
          <p className="text-sm text-ink-muted">
            {categoryLabel(category)} · {difficultyLabel(difficulty)} · {registerLabel(register)} · {speakModeLabel(speakMode)}
          </p>
          <h1 className="mx-auto mt-2 max-w-xl text-2xl font-semibold leading-snug sm:text-4xl">{topic}</h1>
        </div>

        <div className="grid place-items-center px-6 py-4">
          <AudioOrb micStream={micStream} audioRef={call.audioRef} live={connected} onSpeakerChange={setSpeaker} />
          <p role="status" className="-mt-2 flex items-center gap-2 font-display text-xl">
            {(phase === "analyzing" || call.status === "connecting") && <Loader2 className="size-5 animate-spin" />}
            {statusText}
          </p>
          <p className="mt-1 text-sm tabular-nums text-ink-muted">{formatDuration(elapsed)}</p>
        </div>

        <audio ref={call.audioRef} controls className="sr-only" />

        {(call.error || problem || call.microphoneLost) && phase === "call" && (
          <p role="alert" className="mx-6 mb-4 rounded-2xl bg-ink-soft px-4 py-3 text-center text-sm sm:mx-10">
            {problem ??
              (call.microphoneLost
                ? (call.error ?? "O microfone parou. Toque em Reconectar microfone para continuar a chamada.")
                : "A chamada não conectou ou foi interrompida. Comece uma nova chamada para tentar de novo.")}
            {!problem && !call.microphoneLost && call.error && (
              <span className="mt-1 block text-xs text-ink-muted">Detalhe: {call.error}</span>
            )}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3 px-6 pb-8 sm:px-10">
          {idle && phase === "call" && (
            <Button variant="hero" size="xl" onClick={start}>
              <Mic />
              {turns.length ? "Nova chamada" : "Start Voice Session"}
            </Button>
          )}
          {!idle && (
            <>
              <Button
                variant="secondary"
                size="xl"
                disabled={!connected}
                onClick={toggleMute}
                aria-pressed={call.muted}
              >
                {call.muted ? <MicOff /> : <Mic />}
                {call.muted ? "Ativar microfone" : "Silenciar"}
              </Button>
              {call.playbackBlocked && (
                <Button variant="secondary" size="xl" onClick={call.resumePlayback}>
                  <Volume2 />
                  Ouvir Sam
                </Button>
              )}
              {call.microphoneLost && (
                <Button variant="hero" size="xl" onClick={() => call.reconnectMicrophone()}>
                  <RefreshCw />
                  Reconectar microfone
                </Button>
              )}
            </>
          )}
          <Button variant="secondary" size="xl" onClick={() => setShowCaptions(!showCaptions)} aria-pressed={showCaptions}>
            {showCaptions ? <CaptionsOff /> : <Captions />}
            Transcrição
          </Button>
          {canFinish && (
            <Button variant={idle ? "secondary" : "hero"} size="xl" onClick={finish}>
              {idle ? <Sparkles /> : <PhoneOff />}
              Finish &amp; See Feedback
            </Button>
          )}
          {!idle && !canFinish && phase === "call" && (
            <Button variant="secondary" size="xl" onClick={call.stop} disabled={call.status === "stopping"}>
              <PhoneOff />
              Encerrar
            </Button>
          )}
        </div>
      </section>

      {idle && turns.length === 0 && phase === "call" && (
        <p className="mt-5 text-center text-sm text-muted-foreground">
          {speakMode === "portuguese"
            ? "Ao iniciar, o navegador pede acesso ao microfone. Fale em português: Sam entende, responde em inglês e mostra como dizer a ideia."
            : "Ao iniciar, o navegador pede acesso ao microfone. Sam cumprimenta você e faz perguntas; ele não corrige seu inglês durante a conversa. Se travar, fale em português: ele entende e mostra como dizer em inglês."}
        </p>
      )}
      {connected && userWords < MIN_USER_WORDS && (
        <p className="mt-5 text-center text-sm text-muted-foreground">
          Fale pelo menos algumas frases para o relatório ter o que analisar.
        </p>
      )}
      {connected && (
        <p className="mt-3 text-center text-sm text-muted-foreground">{recognitionListeningHint(speakMode)}</p>
      )}
      {connected && (
        <p className="mt-2 text-center text-sm text-muted-foreground">
          Fale a frase inteira, pause cerca de 2 segundos e só então o Sam responde.
        </p>
      )}

      {showCaptions && (
        <section aria-label="Transcrição" className="mt-6 rounded-3xl border border-border bg-card p-5 shadow-soft sm:p-7">
          <h2 className="text-lg font-semibold">Transcrição de apoio</h2>
          {turns.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">A conversa aparece aqui conforme vocês falam.</p>
          ) : (
            <ol className="mt-4 grid gap-3">
              {turns.map((turn, index) => (
                <li key={index} className={turn.role === "user" ? "justify-self-end" : "justify-self-start"}>
                  <span className="mb-1 block text-xs font-medium text-muted-foreground">
                    {turn.role === "user" ? "Você" : "Sam"}
                  </span>
                  <span
                    className={
                      turn.role === "user"
                        ? "block max-w-prose rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-primary-foreground"
                        : "block max-w-prose rounded-2xl rounded-bl-sm bg-secondary px-4 py-2.5"
                    }
                  >
                    {turn.text}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
    </main>
  );
}
