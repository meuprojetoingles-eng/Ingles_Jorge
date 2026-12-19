import { z } from "zod";

import { isRegister, type Register } from "./register";
import { isSpeakMode, type SpeakMode } from "./speak-mode";

const phrasePair = z.object({ expression: z.string(), note: z.string() });
const repairPair = z.object({ expression: z.string(), when: z.string() });
const gapItem = z.object({
  quote: z.string(),
  issue: z.string(),
  kind: z.string(),
  suggested_english: z.string().optional(),
});
const everydayChunk = z.object({ chunk: z.string(), meaning: z.string(), example: z.string() });

export const scorecardSchema = z.object({
  clarity_score: z.number(),
  summary: z.string(),
  highlight_vocabulary: z.array(phrasePair).default([]),
  gaps: z.array(gapItem).default([]),
  native_rewrites: z.array(z.object({ original: z.string(), native: z.string(), why: z.string() })).default([]),
  vault: z.array(z.object({ expression: z.string(), meaning: z.string(), example: z.string() })).default([]),
  discourse_markers: z.array(phrasePair).default([]),
  repair_phrases: z.array(repairPair).default([]),
  everyday_chunk: everydayChunk.nullable().default(null),
  /** Saved with the report when the learner chose a register on the call (not from the model). */
  register: z.enum(["casual", "neutral", "polite"]).optional(),
  /** Saved with the report when the learner chose to speak English or Portuguese. */
  speakMode: z.enum(["english", "portuguese"]).optional(),
});

export type Scorecard = z.infer<typeof scorecardSchema>;

/** Applies defaults so older stored reports still render after the scorecard grows. */
export function parseScorecard(data: unknown): Scorecard | null {
  if (!data || typeof data !== "object") return null;
  const raw = data as Record<string, unknown>;
  const gaps = Array.isArray(raw.gaps)
    ? raw.gaps.map((item) => {
        const gap = item as Record<string, unknown>;
        return {
          quote: String(gap.quote ?? ""),
          issue: String(gap.issue ?? ""),
          kind: String(gap.kind ?? ""),
          suggested_english: typeof gap.suggested_english === "string" ? gap.suggested_english : "",
        };
      })
    : [];

  const parsed = scorecardSchema.safeParse({
    clarity_score: raw.clarity_score,
    summary: raw.summary,
    highlight_vocabulary: raw.highlight_vocabulary ?? [],
    gaps,
    native_rewrites: raw.native_rewrites ?? [],
    vault: raw.vault ?? [],
    discourse_markers: raw.discourse_markers ?? [],
    repair_phrases: raw.repair_phrases ?? [],
    everyday_chunk: raw.everyday_chunk ?? null,
    register: isRegister(raw.register) ? raw.register : undefined,
    speakMode: isSpeakMode(raw.speakMode) ? raw.speakMode : undefined,
  });
  return parsed.success ? parsed.data : null;
}

export function withSessionRegister(scorecard: Scorecard, register: Register): Scorecard {
  return { ...scorecard, register };
}

export function withSessionSpeakMode(scorecard: Scorecard, speakMode: SpeakMode): Scorecard {
  return { ...scorecard, speakMode };
}

export const gapKindLabels: Record<string, string> = {
  hesitation: "Hesitação",
  false_cognate: "Falso cognato",
  literal_translation: "Tradução literal",
  grammar: "Estrutura",
  vocabulary: "Vocabulário",
};

/** The score shown to the learner is always a whole number from 0 to 100. */
export function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}

export function scoreLabel(score: number): string {
  if (score >= 85) return "Cristalino";
  if (score >= 70) return "Claro";
  if (score >= 50) return "Quase lá";
  return "Em construção";
}
