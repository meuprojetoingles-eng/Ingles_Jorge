import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

import { GeminiApiError } from "./gemini.server";
import { generateNativeCorrection } from "./native-correct.server";
import { registerIds } from "./register";
import { speakModeIds } from "./speak-mode";
import { difficultyIds } from "./topics";

const inputSchema = z.object({
  topic: z.string().trim().min(1).max(160),
  difficulty: z.enum(difficultyIds),
  register: z.enum(registerIds).optional(),
  speakMode: z.enum(speakModeIds).optional(),
  transcript: z.string().trim().min(1).max(24_000),
});

export type CorrectMonologueResult =
  | { native: string; why: string }
  | { error: "correct"; detail?: string };

/** Rewrites the learner monologue into natural English (Gemini). */
export const correctMonologue = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => inputSchema.parse(data))
  .handler(async ({ data }): Promise<CorrectMonologueResult> => {
    try {
      return await generateNativeCorrection(data);
    } catch (error) {
      console.error("Native correction failed", error);
      const detail = error instanceof GeminiApiError ? error.message : undefined;
      return { error: "correct", detail };
    }
  });