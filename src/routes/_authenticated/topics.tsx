import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight, Clock, Flame, Mic } from "lucide-react";
import { useState, type FormEvent } from "react";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { pageHead } from "@/lib/seo";
import { isRegister, registers } from "@/lib/register";
import { isSpeakMode, speakModes } from "@/lib/speak-mode";
import {
  categories,
  categoryLabel,
  dailyChallenge,
  difficulties,
  difficultyLabel,
  isDifficulty,
  topics,
} from "@/lib/topics";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/topics")({
  validateSearch: z.object({
    category: z.string().optional(),
    level: z.string().optional(),
    register: z.string().optional(),
    speakMode: z.string().optional(),
  }),
  head: () => pageHead("Tópicos", "Escolha um tema e um nível para a sua próxima sessão de voz."),
  component: TopicsPage,
});

function TopicsPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const [free, setFree] = useState("");
  const level = isDifficulty(search.level) ? search.level : "medium";
  const register = isRegister(search.register) ? search.register : "neutral";
  const speakMode = isSpeakMode(search.speakMode) ? search.speakMode : "english";
  const category = categories.some((item) => item.id === search.category) ? search.category : undefined;
  const daily = dailyChallenge(new Date());
  const visible = topics.filter((topic) => topic.difficulty === level && (!category || topic.category === category));

  function startFree(event: FormEvent) {
    event.preventDefault();
    const topic = free.trim();
    if (!topic) return;
    void navigate({ to: "/call", search: { topic, category: "free", difficulty: level, register, speakMode } });
  }

  const chip = "rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors";
  const chipOn = "border-foreground bg-foreground text-background";
  const chipOff = "border-border bg-card text-muted-foreground hover:text-foreground";

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      <section className="rounded-3xl bg-ink p-6 text-ink-foreground shadow-soft sm:p-10">
        <p className="inline-flex items-center gap-2 text-sm font-medium text-ink-muted">
          <Flame className="size-4 text-primary-glow" />
          Daily Challenge
        </p>
        <h1 className="mt-3 max-w-2xl text-3xl font-semibold leading-tight sm:text-5xl">
          Explain: {daily.title.charAt(0).toLowerCase() + daily.title.slice(1)} in {daily.seconds} seconds
        </h1>
        <p className="mt-3 text-ink-muted">
          {categoryLabel(daily.category)} · {difficultyLabel(daily.difficulty)}
        </p>
        <Button asChild variant="hero" size="xl" className="mt-7">
          <Link
            to="/call"
            search={{ topic: daily.title, category: daily.category, difficulty: daily.difficulty, register, speakMode }}
          >
            <Mic />
            Start Voice Session
          </Link>
        </Button>
      </section>

      <section className="mt-12">
        <h2 className="text-2xl font-semibold">Língua da sua fala</h2>
        <p className="mt-1 text-muted-foreground">
          Fale em inglês para praticar a conversa, ou em português para ouvir o Sam devolver a ideia em inglês.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {speakModes.map((item) => (
            <Link
              key={item.id}
              to="/topics"
              search={(previous) => ({ ...previous, speakMode: item.id })}
              className={cn(chip, speakMode === item.id ? chipOn : chipOff)}
              title={item.hint}
            >
              {item.label}
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-12">
        <h2 className="text-2xl font-semibold">Tom da conversa</h2>
        <p className="mt-1 text-muted-foreground">Casual, neutro ou mais educado — Sam segue o mesmo estilo na chamada.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {registers.map((item) => (
            <Link
              key={item.id}
              to="/topics"
              search={(previous) => ({ ...previous, register: item.id })}
              className={cn(chip, register === item.id ? chipOn : chipOff)}
              title={item.hint}
            >
              {item.label}
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-12">
        <h2 className="text-2xl font-semibold">Escolha o nível</h2>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {difficulties.map((item) => (
            <Link
              key={item.id}
              to="/topics"
              search={(previous) => ({ ...previous, level: item.id })}
              className={cn(
                "rounded-2xl border p-4 transition-colors",
                item.id === level ? "border-primary bg-card shadow-soft" : "border-border bg-card/50 hover:bg-card",
              )}
            >
              <span className="font-display text-lg font-semibold">{item.label}</span>
              <span className="mt-0.5 block text-sm text-muted-foreground">{item.hint}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-12">
        <h2 className="text-2xl font-semibold">Temas</h2>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link
            to="/topics"
            search={(previous) => ({ level: previous.level, register: previous.register, speakMode: previous.speakMode })}
            className={cn(chip, category ? chipOff : chipOn)}
          >
            Todos
          </Link>
          {categories.map((item) => (
            <Link
              key={item.id}
              to="/topics"
              search={(previous) => ({ ...previous, category: item.id })}
              className={cn(chip, category === item.id ? chipOn : chipOff)}
            >
              {item.label}
            </Link>
          ))}
        </div>

        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((topic) => (
            <li key={topic.id}>
              <Link
                to="/call"
                search={{ topic: topic.title, category: topic.category, difficulty: topic.difficulty, register, speakMode }}
                className="group flex h-full flex-col rounded-2xl border border-border bg-card p-5 shadow-soft transition-transform hover:-translate-y-0.5"
              >
                <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {categoryLabel(topic.category)}
                </span>
                <span className="mt-2 font-display text-xl font-semibold leading-snug">{topic.title}</span>
                <span className="mt-auto flex items-center justify-between pt-5 text-sm text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="size-4" />
                    {topic.seconds}s
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-primary">
                    Explicar
                    <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {visible.length === 0 && (
          <p className="mt-6 text-muted-foreground">Nenhum tema desta categoria neste nível. Troque o nível ou use o tema livre.</p>
        )}
      </section>

      <section className="mt-12 rounded-3xl border border-border bg-card p-6 shadow-soft sm:p-8">
        <h2 className="text-2xl font-semibold">Tema livre</h2>
        <p className="mt-1 text-muted-foreground">
          {speakMode === "portuguese"
            ? "Digite o tema que você quer explicar. Nesta chamada você fala em português e o Sam responde em inglês. O nível escolhido acima vale aqui também."
            : "Digite, em inglês, o que você quer explicar. Se travar na conversa, pode falar em português que o Sam ajuda. O nível escolhido acima vale aqui também."}
        </p>
        <form onSubmit={startFree} className="mt-5 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
          <Input
            aria-label="Tema livre"
            placeholder="e.g. How vaccines work"
            maxLength={120}
            value={free}
            onChange={(event) => setFree(event.target.value)}
            className="h-12 rounded-full px-5"
          />
          <Button type="submit" variant="hero" size="xl" disabled={!free.trim()}>
            <Mic />
            Start Voice Session
          </Button>
        </form>
      </section>
    </main>
  );
}
