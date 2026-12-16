import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, AudioLines, MessageCircleQuestion, NotebookPen, Sparkles } from "lucide-react";

import { Wordmark } from "@/components/app-header";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Feynman English AI — fale inglês explicando ideias simples" },
      {
        name: "description",
        content:
          "Conversa por voz em tempo real com uma IA curiosa. Você explica, ela pergunta, e no final recebe um relatório de clareza e expressões naturais.",
      },
      { property: "og:title", content: "Feynman English AI — fale inglês explicando ideias simples" },
      {
        property: "og:description",
        content: "Explique um tema em inglês para uma IA curiosa e receba seu Feynman Clarity Score.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

const steps = [
  {
    icon: NotebookPen,
    title: "Escolha um conceito",
    text: "Um tema do dia a dia, de tecnologia, viagens, negócios, um dilema — ou o que você quiser.",
  },
  {
    icon: AudioLines,
    title: "Explique em voz alta",
    text: "Fale em inglês simples com Sam, um aprendiz curioso que nunca corrige você no meio da frase.",
  },
  {
    icon: MessageCircleQuestion,
    title: "Descubra as lacunas",
    text: "As perguntas de Sam mostram onde a explicação travou ou ficou confusa.",
  },
  {
    icon: Sparkles,
    title: "Refine como um nativo",
    text: "Receba seu Clarity Score e veja como um nativo diria as mesmas frases.",
  },
];

function Landing() {
  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-5 sm:px-6">
        <Wordmark />
        <Button asChild variant="ghost" size="sm">
          <Link to="/auth">Entrar</Link>
        </Button>
      </header>

      <main>
        <section className="bg-ruled">
          <div className="mx-auto max-w-5xl px-4 pb-20 pt-14 sm:px-6 sm:pt-24">
            <p className="mb-5 inline-block rounded-full border border-border bg-card px-3 py-1 text-sm font-medium text-muted-foreground">
              Conversação em inglês com a Técnica Feynman
            </p>
            <h1 className="max-w-3xl text-5xl font-semibold leading-[1.05] sm:text-7xl">
              Se você consegue <span className="highlighter">explicar</span>, você consegue falar.
            </h1>
            <p className="mt-6 max-w-xl text-lg text-muted-foreground">
              Pare de decorar regras. Explique ideias simples em inglês, por voz, para uma IA que se comporta como um
              aprendiz curioso — e destrave a fluência de verdade.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-4">
              <Button asChild variant="hero" size="xl">
                <Link to="/topics">
                  Start Voice Session
                  <ArrowRight />
                </Link>
              </Button>
              <p className="text-sm text-muted-foreground">Do iniciante (A1) ao avançado (C1): para quem trava na hora de falar.</p>
            </div>

            <figure className="mt-16 max-w-2xl rounded-3xl bg-ink p-7 text-ink-foreground shadow-soft sm:p-9">
              <blockquote className="font-display text-2xl leading-snug sm:text-3xl">
                “Wait, so what actually heats the food up?”
              </blockquote>
              <figcaption className="mt-4 text-sm text-ink-muted">
                Sam, seu aluno curioso — pergunta como quem quer aprender, não como quem corrige.
              </figcaption>
            </figure>
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-4 py-20 sm:px-6">
          <h2 className="max-w-2xl text-3xl font-semibold sm:text-4xl">Quatro passos, uma conversa.</h2>
          <ol className="mt-10 grid gap-5 sm:grid-cols-2">
            {steps.map((step, index) => (
              <li key={step.title} className="rounded-2xl border border-border bg-card p-6 shadow-soft">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground">
                    <step.icon className="size-5" />
                  </span>
                  <span className="text-sm font-medium text-muted-foreground">Passo {index + 1}</span>
                </div>
                <h3 className="mt-4 text-xl font-semibold">{step.title}</h3>
                <p className="mt-2 text-muted-foreground">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer className="border-t border-border py-8 text-center text-sm text-muted-foreground">
        “Se você não consegue explicar algo de forma simples, você não entendeu de verdade.”
      </footer>
    </div>
  );
}
