import { geminiGenerateContent, getGeminiScorecardModel } from "./gemini.server";
import { isRegister, registerLabel } from "./register";
import { isSpeakMode, speakModeLabel } from "./speak-mode";
import { isDifficulty, learnerLevel } from "./topics";

const geminiJsonSchema = {
  type: "object",
  properties: {
    native: { type: "string" },
    why: { type: "string" },
  },
  required: ["native", "why"],
  additionalProperties: false,
} as const;

const englishInstructions = `You are an English fluency coach for Brazilian learners.
They recorded a monologue explaining a topic out loud in English (speech-to-text transcript).
Rewrite the full explanation as one coherent passage a native speaker would say naturally:
same ideas and order, plain vocabulary suited to the learner level, correct grammar and collocations.
Do not add facts they did not mention. Do not invent content missing from the transcript.
Ignore recognition spelling and punctuation quirks.
Return JSON:
- native: the full rewritten explanation in English (one or more paragraphs).
- why: one or two short encouraging sentences in Brazilian Portuguese on the main improvement.`;

const portugueseInstructions = `You are an English fluency coach for Brazilian learners.
They explained a topic out loud in Brazilian Portuguese (speech-to-text transcript).
Produce how a native English speaker would explain the same ideas at their level: one coherent English passage.
Do not add facts they did not mention.
Return JSON:
- native: the full explanation in natural English.
- why: one or two short encouraging sentences in Brazilian Portuguese.`;

function parseModelJson(output: string): unknown {
  const trimmed = output.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return JSON.parse(fenced?.[1] ?? trimmed);
}

export type NativeCorrection = { native: string; why: string };

export async function generateNativeCorrection(input: {
  topic: string;
  difficulty: string;
  register?: string;
  speakMode?: string;
  transcript: string;
}): Promise<NativeCorrection> {
  const register = isRegister(input.register) ? input.register : "neutral";
  const speakMode = isSpeakMode(input.speakMode) ? input.speakMode : "english";
  const level = isDifficulty(input.difficulty) ? learnerLevel(input.difficulty) : "B1 to C1";
  const userContent = `Topic title: ${input.topic}
Learner level: ${level}
Difficulty: ${input.difficulty}
Speech register: ${registerLabel(register)}
Learner speech language: ${speakModeLabel(speakMode)}

Learner transcript (speech recognition):
${input.transcript.trim()}`;

  const { text: output } = await geminiGenerateContent({
    model: getGeminiScorecardModel(),
    systemInstruction: speakMode === "portuguese" ? portugueseInstructions : englishInstructions,
    contents: [{ role: "user", parts: [{ text: userContent }] }],
    generationConfig: {
      temperature: 0.35,
      responseMimeType: "application/json",
      responseSchema: geminiJsonSchema,
    },
  });
  if (!output.trim()) throw new Error("A correção não foi gerada");
  const parsed = parseModelJson(output) as { native?: string; why?: string };
  const native = parsed.native?.trim();
  const why = parsed.why?.trim();
  if (!native) throw new Error("Resposta de correção inválida");
  return { native, why: why ?? "" };
}