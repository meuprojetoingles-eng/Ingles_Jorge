import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, type ErrorComponentProps } from "@tanstack/react-router";
import { Flame, Search, Trash2, Volume2 } from "lucide-react";
import { useState } from "react";

import { ShadowingPractice } from "@/components/shadowing";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { computeStreak, dayKey, lastDays } from "@/lib/progress";
import { formatDuration, recentSessionsQuery, statsQuery, vaultQuery } from "@/lib/queries";
import { pageHead } from "@/lib/seo";
import { speak } from "@/lib/speech";

export const Route = createFileRoute("/_authenticated/progress")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(statsQuery),
      context.queryClient.ensureQueryData(recentSessionsQuery),
      context.queryClient.ensureQueryData(vaultQuery),
    ]),
  head: () => pageHead("Progresso", "Minutos falados, sequência de dias, média do Clarity Score e seu banco de expressões."),
  component: ProgressPage,
  errorComponent: ({ error }: ErrorComponentProps) => (
    <main className="mx-auto max-w-xl px-4 py-20 text-center">
      <h1 className="text-3xl font-semibold">Não foi possível carregar seu progresso</h1>
      <p className="mt-2 text-muted-foreground">{error instanceof Error ? "Atualize a página para tentar de novo." : ""}</p>
    </main>
  ),
  notFoundComponent: () => null,
});

function ProgressPage() {
  const queryClient = useQueryClient();
  const { data: stats } = useSuspenseQuery(statsQuery);
  const { data: sessions } = useSuspenseQuery(recentSessionsQuery);
  const { data: vault } = useSuspenseQuery(vaultQuery);
  const [filter, setFilter] = useState("");

  const today = dayKey(new Date());
  const streak = computeStreak(
    stats.days.map((day) => day.day),
    today,
  );
  const fortnight = lastDays(stats.days, today, 14);
  const peak = Math.max(60, ...fortnight.map((day) => day.seconds));

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("vault_items").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["vault"] }),
  });

  const words = vault.filter((item) =>
    `${item.expression} ${item.meaning}`.toLowerCase().includes(filter.trim().toLowerCase()),
  );
  const quickPractice = vault.slice(0, 3);
  const tiles = [
    { label: "Minutos falados", value: String(Math.round(stats.total_seconds / 60)) },
    { label: "Dias seguidos", value: String(streak), icon: true },
    { label: "Média do Clarity Score", value: stats.session_count ? String(stats.avg_score) : "—" },
    { label: "Sessões", value: String(stats.session_count) },
  ];
  const card = "rounded-3xl border border-border bg-card p-6 shadow-soft sm:p-8";

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      <h1 className="text-4xl font-semibold sm:text-5xl">Seu progresso</h1>

      <ul className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {tiles.map((tile) => (
          <li key={tile.label} className="rounded-2xl border border-border bg-card p-5 shadow-soft">
            <span className="flex items-center gap-2 font-display text-4xl font-semibold">
              {tile.icon && <Flame className="size-7 text-primary" />}
              {tile.value}
            </span>
            <span className="mt-1 block text-sm text-muted-foreground">{tile.label}</span>
          </li>
        ))}
      </ul>

      {quickPractice.length > 0 && (
        <section className={`${card} mt-6`}>
          <h2 className="text-2xl font-semibold">Prática rápida</h2>
          <p className="mt-1 text-sm text-muted-foreground">Três expressões do seu vault — ouça e repita com shadowing.</p>
          <ul className="mt-5 grid gap-4 lg:grid-cols-3">
            {quickPractice.map((item) => (
              <li key={item.id} className="rounded-2xl border border-border p-4">
                <button
                  type="button"
                  onClick={() => speak(item.example || item.expression)}
                  className="inline-flex items-center gap-1.5 font-display text-lg font-semibold hover:text-primary"
                >
                  {item.expression}
                  <Volume2 className="size-4" />
                </button>
                <p className="mt-1 text-sm text-muted-foreground">{item.meaning}</p>
                <ShadowingPractice sentence={item.example || item.expression} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={`${card} mt-6`}>
        <h2 className="text-2xl font-semibold">Últimos 14 dias</h2>
        <p className="mt-1 text-sm text-muted-foreground">Altura = minutos falados. O número acima é o Clarity Score médio do dia.</p>
        <ol className="mt-6 flex h-44 items-end gap-1.5 sm:gap-3">
          {fortnight.map((day) => (
            <li key={day.day} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
              <span className="text-xs font-medium tabular-nums text-muted-foreground">{day.sessions ? day.avg_score : ""}</span>
              <span
                title={`${day.day}: ${formatDuration(day.seconds)}`}
                className={day.sessions ? "w-full rounded-t-lg bg-gradient-primary" : "w-full rounded-t-lg bg-secondary"}
                style={{ height: `${Math.max(4, (day.seconds / peak) * 100)}%` }}
              />
              <span className="text-[0.65rem] tabular-nums text-muted-foreground">{day.day.slice(8)}</span>
            </li>
          ))}
        </ol>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className={card}>
          <h2 className="text-2xl font-semibold">Sessões recentes</h2>
          {sessions.length === 0 ? (
            <div className="mt-4">
              <p className="text-muted-foreground">Você ainda não fez nenhuma sessão.</p>
              <Button asChild variant="hero" className="mt-4 rounded-full">
                <Link to="/topics">Escolher um tema</Link>
              </Button>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-border">
              {sessions.map((session) => (
                <li key={session.id}>
                  <Link
                    to="/sessions/$id"
                    params={{ id: session.id }}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3 hover:text-primary"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{session.topic}</span>
                      <span className="text-sm text-muted-foreground">
                        {new Date(session.created_at).toLocaleDateString("pt-BR")} · {formatDuration(session.duration_seconds)}
                      </span>
                    </span>
                    <span className="shrink-0 rounded-full bg-accent px-3 py-1 font-display text-lg font-semibold text-accent-foreground">
                      {session.clarity_score}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={card}>
          <h2 className="text-2xl font-semibold">Personal Word Vault</h2>
          <p className="mt-1 text-sm text-muted-foreground">Expressões recomendadas nas suas sessões, para revisão rápida.</p>
          {vault.length > 0 && (
            <div className="relative mt-4">
              <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Buscar expressão"
                placeholder="Buscar expressão"
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                className="h-11 rounded-full pl-10"
              />
            </div>
          )}
          {vault.length === 0 ? (
            <p className="mt-4 text-muted-foreground">Seu banco de expressões se enche a cada relatório.</p>
          ) : (
            <ul className="mt-4 grid max-h-[32rem] gap-3 overflow-y-auto pr-1">
              {words.map((item) => (
                <li key={item.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 rounded-2xl bg-secondary p-4">
                  <div className="min-w-0">
                    <p className="font-display text-lg font-semibold">{item.expression}</p>
                    <p className="text-sm text-muted-foreground">{item.meaning}</p>
                    {item.example && <p className="mt-1.5 text-sm italic">“{item.example}”</p>}
                  </div>
                  <div className="flex shrink-0 flex-col gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Ouvir ${item.expression}`}
                      onClick={() => {
                        window.speechSynthesis.cancel();
                        const utterance = new SpeechSynthesisUtterance(item.example || item.expression);
                        utterance.lang = "en-US";
                        window.speechSynthesis.speak(utterance);
                      }}
                    >
                      <Volume2 />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Remover ${item.expression}`}
                      disabled={remove.isPending}
                      onClick={() => remove.mutate(item.id)}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </li>
              ))}
              {words.length === 0 && <li className="text-sm text-muted-foreground">Nenhuma expressão encontrada.</li>}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
