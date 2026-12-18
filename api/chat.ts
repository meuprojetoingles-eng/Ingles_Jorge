import {
  formatGeminiApiError,
  geminiGenerateContent,
  getGeminiApiKey,
  type GeminiContent,
} from "../src/lib/gemini.server";
import {
  normalizeSamContext,
  samConversationSystemInstruction,
  samOpeningUserMessage,
} from "../src/lib/sam-prompts";

export default async function handler(req: { method?: string; body?: unknown }, res: { status: (code: number) => { json: (body: unknown) => void } }) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    getGeminiApiKey();
  } catch {
    return res.status(500).json({ error: "GEMINI_API_KEY ausente no servidor" });
  }

  try {
    const body = (req.body ?? {}) as {
      messages?: Array<{ role: string; text: string }>;
      topic?: string;
      difficulty?: string;
      register?: string;
    };
    const context = normalizeSamContext(body);
    const history = body.messages ?? [];

    const contents: GeminiContent[] =
      history.length > 0
        ? history.map((m) => ({
            role: m.role === "assistant" ? "model" : "user",
            parts: [{ text: m.text }],
          }))
        : [{ role: "user", parts: [{ text: samOpeningUserMessage(context) }] }];

    const { text: reply } = await geminiGenerateContent({
      systemInstruction: samConversationSystemInstruction(context),
      contents,
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 150,
      },
    });

    return res.status(200).json({
      reply: reply || "Sorry, I didn't catch that. Could you say it again?",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Chat request failed";
    const status = message.includes("GEMINI_API_KEY") ? 500 : 502;
    return res.status(status).json({
      error: message.includes("API Gemini") ? message : formatGeminiApiError(502, message),
    });
  }
}