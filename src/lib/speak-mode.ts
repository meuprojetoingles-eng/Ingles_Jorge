/** Which language the learner speaks on the call. Sam always answers in English. */
export const speakModeIds = ["english", "portuguese"] as const;
export type SpeakMode = (typeof speakModeIds)[number];

export const speakModes: Array<{ id: SpeakMode; label: string; hint: string }> = [
  { id: "english", label: "Falo em inglês", hint: "Você explica em inglês; Sam responde em inglês" },
  { id: "portuguese", label: "Falo em português", hint: "Você explica em português; Sam responde em inglês" },
];

export function isSpeakMode(value: unknown): value is SpeakMode {
  return typeof value === "string" && (speakModeIds as readonly string[]).includes(value);
}

export function speakModeLabel(id: string): string {
  return speakModes.find((item) => item.id === id)?.label ?? "Falo em inglês";
}

export function recognitionLang(mode: SpeakMode): "en-US" | "pt-BR" {
  return mode === "portuguese" ? "pt-BR" : "en-US";
}

export function recognitionListeningHint(mode: SpeakMode): string {
  return mode === "portuguese"
    ? "O microfone transcreve em português (pt-BR)."
    : "O microfone transcreve em inglês (en-US). Se você explicar em português, volte em Tópicos e escolha Falo em português.";
}
