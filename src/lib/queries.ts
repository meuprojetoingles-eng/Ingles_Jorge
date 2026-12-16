import { queryOptions } from "@tanstack/react-query";
import { notFound } from "@tanstack/react-router";
import { z } from "zod";

import { supabase } from "@/integrations/supabase/client";

import { parseScorecard } from "./scorecard";

const turnsSchema = z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string() }));
const statsSchema = z.object({
  total_seconds: z.number(),
  session_count: z.number(),
  avg_score: z.number(),
  days: z.array(z.object({ day: z.string(), seconds: z.number(), sessions: z.number(), avg_score: z.number() })),
});

export const sessionQuery = (id: string) =>
  queryOptions({
    queryKey: ["session", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("practice_sessions").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      if (!data) throw notFound();
      const scorecard = parseScorecard(data.scorecard);
      const transcript = turnsSchema.safeParse(data.transcript);
      const { data: prior } = await supabase
        .from("practice_sessions")
        .select("id, clarity_score, created_at")
        .eq("topic", data.topic)
        .neq("id", data.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      const { data: signed } = data.audio_path
        ? await supabase.storage.from("recordings").createSignedUrl(data.audio_path, 3600)
        : { data: null };
      return {
        id: data.id,
        topic: data.topic,
        category: data.category,
        difficulty: data.difficulty,
        durationSeconds: data.duration_seconds,
        clarityScore: data.clarity_score,
        createdAt: data.created_at,
        scorecard,
        transcript: transcript.success ? transcript.data : [],
        audioUrl: signed?.signedUrl ?? null,
        priorSession: prior
          ? { id: prior.id, clarityScore: prior.clarity_score, createdAt: prior.created_at }
          : null,
      };
    },
  });

export const recentSessionsQuery = queryOptions({
  queryKey: ["sessions", "recent"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("practice_sessions")
      .select("id, topic, category, difficulty, clarity_score, duration_seconds, created_at")
      .order("created_at", { ascending: false })
      .order("id")
      .limit(20);
    if (error) throw error;
    return data;
  },
});

export const statsQuery = queryOptions({
  queryKey: ["sessions", "stats"],
  queryFn: async () => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    const { data, error } = await supabase.rpc("get_progress_stats", { tz });
    if (error) throw error;
    return statsSchema.parse(data);
  },
});

export const vaultQuery = queryOptions({
  queryKey: ["vault"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("vault_items")
      .select("id, expression, meaning, example, created_at")
      .order("created_at", { ascending: false })
      .order("id")
      .limit(300);
    if (error) throw error;
    return data;
  },
});

export function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = String(seconds % 60).padStart(2, "0");
  return `${minutes}:${rest}`;
}
