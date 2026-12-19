import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, type ErrorComponentProps } from "@tanstack/react-router";
import { ArrowRight, Mic, Volume2 } from "lucide-react";

import { ShadowingPractice } from "@/components/shadowing";
import { Button } from "@/components/ui/button";
import { formatDuration, sessionQuery } from "@/lib/queries";
import { gapKindLabels, scoreLabel } from "@/lib/scorecard";
import { pageHead } from "@/lib/seo";
import { speak } from "@/lib/speech";
import { isRegister } from "@/lib/register";
import { isSpeakMode, speakModeLabel } from "@/lib/speak-mode";
import { categoryLabel, difficultyLabel, isDifficulty } from "@/lib/topics";

export const Route = createFileRoute("/_authenticated/sessions/$id")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(sessionQuery(params.id)),
  head: () => pageHead("Feynman Scorecard", "Seu relatório: clareza, vocabulário, lacunas e como um nativo diria."),
  component: ScorecardPage,
  errorComponent: ({ error }: ErrorComponentProps) => (
    <Missing message={error instanceof Error ? "Não foi possível abrir este relatório." : "Algo deu errado."} />
  ),
  notFoundComponent: () => <Missing message="Este relatório não existe ou não é seu." />,
});

function Missing({ message }: { message: string }) {
  return (
    <main className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="text-3xl font-semibold">{message}</h1>
      <Button asChild className="mt-6 rounded-full">
        <Link to="/topics">Voltar aos tópicos</Link>
      </Button>
    </main>
  );
}

function ScoreRing({ score }: { score: number }) {
  const circumference = 2 * Math.PI * 52;
  return (
    <div className="relative grid size-40 shrink-0 place-items-center">
      <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="60" cy="60" r="52" fill="none" strokeWidth="10" className="stroke-ink-soft" />
        <circle
          cx="60"
          cy="60"
          r="52"
          fill="none"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - score / 100)}
          className="stroke-primary-glow"
        />
      </svg>
      <div className="absolute text-center">
        <span className="block font-display text-5xl font-semibold leading-none">{score}</span>
        <span className="text-xs text-ink-muted">de 100</span>
      </div>
    </div>
  );
}

function ScorecardPage() {
  const { id } = Route.useParams();
  const { data: session } = useSuspenseQuery(sessionQuery(id));
  const card = session.scorecard;
  const section = "mt-6 rounded-3xl border border-border bg-card p-6 shadow-soft sm:p-8";
  const register = card?.register && isRegister(card.register) ? card.register : "neutral";
  const speakMode = card?.speakMode && isSpeakMode(card.speakMode) ? card.speakMode : "english";
  const clarityDelta =
    session.priorSession != null ? session.clarityScore - session.priorSession.clarityScore : null;

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      <section className="rounded-[2rem] bg-ink p-6 text-ink-foreground shadow-soft sm:p-10">
        <p className="text-sm text-ink-muted">
          Feynman Scorecard · {categoryLabel(session.category)} · {difficultyLabel(session.difficulty)} ·{" "}
          {speakModeLabel(speakMode)} · {formatDuration(session.durationSeconds)}
        </p>
        <div className="mt-5 flex flex-col items-center gap-7 sm:flex-row">
          <ScoreRing score={session.clarityScore} />
          <div className="min-w-0 text-center sm:text-left">
            <p className="text-sm font-medium text-primary-glow">Feynman Clarity Score · {scoreLabel(session.clarityScore)}</p>
            {clarityDelta != null && clarityDelta !== 0 && (
              <p className="mt-1 text-sm text-ink-muted">
                {clarityDelta > 0 ? `+${clarityDelta}` : clarityDelta} pontos em relação à última vez neste tema
              </p>
            )}
            <h1 className="mt-1 text-2xl font-semibold leading-snug sm:text-3xl">{session.topic}</h1>
            {card && <p className="mt-3 text-ink-muted">{card.summary}</p>}
          </div>
        </div>
      </section>

      {!card && <p className={section}>O relatório desta sessão não pôde ser lido.</p>}

      {card && (
        <>
          {card.everyday_chunk && (
            <section className={section}>
              <h2 className="text-2xl font-semibold">Chunk do dia a dia</h2>
              <p className="mt-1 text-sm text-muted-foreground">Uma expressão inteira que nativos usam sem pensar.</p>
              <div className="mt-4 rounded-2xl bg-secondary p-4">
                <button
                  type="button"
                  onClick={() => speak(card.everyday_chunk!.example || card.everyday_chunk!.chunk)}
                  className="inline-flex items-center gap-1.5 font-display text-xl font-semibold hover:text-primary"
                >
                  {card.everyday_chunk.chunk}
                  <Volume2 className="size-4" />
                </button>
                <p className="mt-1 text-sm text-muted-foreground">{card.everyday_chunk.meaning}</p>
                <p className="mt-2 text-sm italic">“{card.everyday_chunk.example}”</p>
                <ShadowingPractice sentence={card.everyday_chunk.chunk} />
              </div>
            </section>
          )}

          {(card.discourse_markers.length > 0 || card.repair_phrases.length > 0) && (
            <section className={section}>
              <h2 className="text-2xl font-semibold">Conversação natural</h2>
              <p className="mt-1 text-sm text-muted-foreground">Marcadores e frases para destravar sem travar o fluxo.</p>
              {card.discourse_markers.length > 0 && (
                <div className="mt-5">
                  <h3 className="font-semibold">Marcadores de discurso</h3>
                  <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                    {card.discourse_markers.map((item, index) => (
                      <li key={index} className="rounded-2xl border border-border p-4">
                        <button
                          type="button"
                          onClick={() => speak(item.expression)}
                          className="inline-flex items-center gap-1.5 font-medium hover:text-primary"
                        >
                          {item.expression}
                          <Volume2 className="size-4" />
                        </button>
                        <p className="mt-1 text-sm text-muted-foreground">{item.note}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {card.repair_phrases.length > 0 && (
                <div className="mt-6">
                  <h3 className="font-semibold">Frases de reparo</h3>
                  <ul className="mt-3 grid gap-3">
                    {card.repair_phrases.map((item, index) => (
                      <li key={index} className="rounded-2xl border border-border p-4">
                        <button
                          type="button"
                          onClick={() => speak(item.expression)}
                          className="inline-flex items-center gap-1.5 font-medium hover:text-primary"
                        >
                          {item.expression}
                          <Volume2 className="size-4" />
                        </button>
                        <p className="mt-1 text-sm text-muted-foreground">{item.when}</p>
                        <ShadowingPractice sentence={item.expression} />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          <section className={section}>
            <h2 className="text-2xl font-semibold">How a Native Would Say It</h2>
            <p className="mt-1 text-sm text-muted-foreground">Sua frase, lado a lado com a versão natural. Ouça, grave a sua repetição e compare.</p>
            {card.native_rewrites.length === 0 ? (
              <p className="mt-4 text-muted-foreground">Nada a reescrever desta vez.</p>
            ) : (
              <ul className="mt-5 grid gap-4">
                {card.native_rewrites.map((item, index) => (
                  <li key={index} className="rounded-2xl border border-border p-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Você disse</span>
                        <p className="mt-1">{item.original}</p>
                      </div>
                      <div>
                        <span className="text-xs font-medium uppercase tracking-wide text-success">Um nativo diria</span>
                        <button
                          type="button"
                          onClick={() => speak(item.native)}
                          className="mt-1 flex w-full items-start gap-2 rounded-xl bg-accent px-3 py-2 text-left font-medium text-accent-foreground transition hover:brightness-95"
                        >
                          <Volume2 className="mt-0.5 size-4 shrink-0" />
                          <span>{item.native}</span>
                        </button>
                      </div>
                    </div>
                    <p className="mt-3 text-sm text-muted-foreground">{item.why}</p>
                    <ShadowingPractice sentence={item.native} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={section}>
            <h2 className="text-2xl font-semibold">Vocabulário destaque</h2>
            {card.highlight_vocabulary.length === 0 ? (
              <p className="mt-4 text-muted-foreground">Fale um pouco mais na próxima sessão para destacarmos suas melhores expressões.</p>
            ) : (
              <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                {card.highlight_vocabulary.map((item, index) => (
                  <li key={index} className="rounded-2xl bg-secondary p-4">
                    <button type="button" onClick={() => speak(item.expression)} className="inline-flex items-center gap-1.5 font-display text-lg font-semibold hover:text-primary">
                      {item.expression}
                      <Volume2 className="size-4" />
                    </button>
                    <p className="mt-1 text-sm text-muted-foreground">{item.note}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={section}>
            <h2 className="text-2xl font-semibold">Gaps &amp; hesitações</h2>
            {card.gaps.length === 0 ? (
              <p className="mt-4 text-muted-foreground">Nenhuma lacuna relevante nesta conversa.</p>
            ) : (
              <ul className="mt-5 grid gap-4">
                {card.gaps.map((item, index) => (
                  <li key={index} className="border-l-4 border-primary pl-4">
                    <span className="inline-block rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium">
                      {gapKindLabels[item.kind] ?? "Observação"}
                    </span>
                    <p className="mt-2 font-display text-lg italic">“{item.quote}”</p>
                    <p className="mt-1 text-sm text-muted-foreground">{item.issue}</p>
                    {item.suggested_english && (
                      <div className="mt-3">
                        <span className="text-xs font-medium uppercase tracking-wide text-success">Tente na próxima vez</span>
                        <button
                          type="button"
                          onClick={() => speak(item.suggested_english!)}
                          className="mt-1 flex w-full items-start gap-2 rounded-xl bg-accent px-3 py-2 text-left font-medium text-accent-foreground transition hover:brightness-95"
                        >
                          <Volume2 className="mt-0.5 size-4 shrink-0" />
                          <span>{item.suggested_english}</span>
                        </button>
                        <ShadowingPractice sentence={item.suggested_english} />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {card.vault.length > 0 && (
            <section className={section}>
              <h2 className="text-2xl font-semibold">Salvo no seu Word Vault</h2>
              <ul className="mt-5 grid gap-4">
                {card.vault.map((item, index) => (
                  <li key={index} className="rounded-2xl border border-border p-4">
                    <button
                      type="button"
                      onClick={() => speak(item.expression)}
                      className="inline-flex items-center gap-1.5 font-display text-lg font-semibold hover:text-primary"
                    >
                      {item.expression}
                      <Volume2 className="size-4" />
                    </button>
                    <p className="mt-1 text-sm text-muted-foreground">{item.meaning}</p>
                    {item.example && <p className="mt-1.5 text-sm italic">“{item.example}”</p>}
                    <ShadowingPractice sentence={item.example || item.expression} />
                  </li>
                ))}
              </ul>
              <Link to="/progress" className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
                Revisar todas as expressões
                <ArrowRight className="size-4" />
              </Link>
            </section>
          )}
        </>
      )}

      <section className={section}>
        <h2 className="text-2xl font-semibold">Áudio e transcrição</h2>
        {session.audioUrl ? (
          <audio controls preload="none" src={session.audioUrl} className="mt-4 w-full" />
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">A gravação da sua voz não ficou disponível nesta sessão.</p>
        )}
        <ol className="mt-5 grid gap-3">
          {session.transcript.map((turn, index) => (
            <li key={index} className="grid gap-0.5">
              <span className="text-xs font-medium text-muted-foreground">{turn.role === "user" ? "Você" : "Sam"}</span>
              <span className={turn.role === "user" ? "font-medium" : "text-muted-foreground"}>{turn.text}</span>
            </li>
          ))}
        </ol>
      </section>

      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button asChild variant="hero" size="xl">
          <Link
            to="/call"
            search={{
              topic: session.topic,
              category: session.category,
              difficulty: isDifficulty(session.difficulty) ? session.difficulty : "medium",
              register,
            }}
          >
            <Mic />
            Explicar de novo
          </Link>
        </Button>
        <Button asChild variant="outline" size="xl">
          <Link to="/progress">Ver progresso</Link>
        </Button>
      </div>
    </main>
  );
}
