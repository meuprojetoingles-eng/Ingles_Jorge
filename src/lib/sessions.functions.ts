import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import { GeminiApiError } from "./gemini.server";
import { generateScorecard } from "./scorecard.server";
import { registerIds } from "./register";
import { speakModeIds } from "./speak-mode";
import { difficultyIds } from "./topics";
import { countUserWords, MIN_USER_WORDS } from "./transcript";

const reportInput = z.object({
  topic: z.string().trim().min(1).max(160),
  category: z.string().trim().min(1).max(40),
  difficulty: z.enum(difficultyIds),
  register: z.enum(registerIds).optional(),
  speakMode: z.enum(speakModeIds).optional(),
  durationSeconds: z.number().int().min(0).max(4000),
  audioPath: z.string().max(300).nullable(),
  transcript: z
    .array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(8000) }))
    .max(600),
});

export type ReportResult =
  | { id: string }
  | { error: "too_short" }
  | { error: "scorecard"; detail?: string }
  | { error: "save" };

/** Scores a finished call and saves the session, its report and the suggested expressions. */
export const createSessionReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => reportInput.parse(data))
  .handler(async ({ data, context }): Promise<ReportResult> => {
    if (countUserWords(data.transcript) < MIN_USER_WORDS) return { error: "too_short" };
    const audioPath = data.audioPath?.startsWith(`${context.userId}/`) ? data.audioPath : null;

    let scorecard;
    try {
      scorecard = await generateScorecard(data);
    } catch (error) {
      console.error("Scorecard generation failed", error);
      const detail = error instanceof GeminiApiError ? error.message : undefined;
      return { error: "scorecard", detail };
    }

    const { data: session, error } = await context.supabase
      .from("practice_sessions")
      .insert({
        topic: data.topic,
        category: data.category,
        difficulty: data.difficulty,
        duration_seconds: data.durationSeconds,
        clarity_score: scorecard.clarity_score,
        transcript: data.transcript,
        scorecard,
        audio_path: audioPath,
      })
      .select("id")
      .single();
    if (error || !session) {
      console.error("Saving the session failed", error);
      return { error: "save" };
    }

    if (scorecard.vault.length) {
      const { error: vaultError } = await context.supabase.from("vault_items").insert(
        scorecard.vault.map((item) => ({
          session_id: session.id,
          expression: item.expression,
          meaning: item.meaning,
          example: item.example,
        })),
      );
      if (vaultError) console.error("Saving vault items failed", vaultError);
    }
    return { id: session.id };
  });
