/** How formal the learner wants to sound on the call — casual, neutral, or polite. */
export const registerIds = ["casual", "neutral", "polite"] as const;
export type Register = (typeof registerIds)[number];

export const registers: Array<{ id: Register; label: string; hint: string }> = [
  { id: "casual", label: "Casual", hint: "Amigos, café, bate-papo" },
  { id: "neutral", label: "Neutro", hint: "Dia a dia, natural" },
  { id: "polite", label: "Educado", hint: "Cliente, chefe, formal leve" },
];

export const registerNotes: Record<Register, string> = {
  casual: `Register: casual. Sound like a friendly peer. Contractions (I'm, gonna, kinda) are fine when they fit.
Encourage everyday fillers they might use with friends (well, you know, I mean) without overdoing it.`,
  neutral: `Register: neutral everyday English. Clear, friendly, and natural — not slangy, not stiff.`,
  polite: `Register: polite and respectful. Model slightly more formal phrasing (would you, could you, I'd like to)
while staying warm; avoid heavy slang or very informal fillers.`,
};

export function isRegister(value: unknown): value is Register {
  return typeof value === "string" && (registerIds as readonly string[]).includes(value);
}

export function registerLabel(id: string): string {
  return registers.find((item) => item.id === id)?.label ?? "Neutro";
}