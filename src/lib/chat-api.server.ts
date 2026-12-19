import { GeminiApiError, geminiGenerateContent, getGeminiApiKey, type GeminiContent } from "./gemini.server";
import {
  normalizeSamContext,
  samConversationSystemInstruction,
  samOpeningUserMessage,
} from "./sam-prompts";

/** POST /api/chat — Sam replies for the free voice path (Web Speech + Gemini). */
export async function handleChatRequest(request: Request): Promise<Response> {
  if (request.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  try {
    getGeminiApiKey();
  } catch {
    return Response.json({ error: "GEMINI_API_KEY ausente no servidor" }, { status: 500 });
  }

  try {
    const body = (await request.json()) as {
      messages?: Array<{ role: string; text: string }>;
      topic?: string;
      difficulty?: string;
      register?: string;
      speakMode?: string;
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

    return Response.json({
      reply: reply || "Sorry, I didn't catch that. Could you say it again?",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Chat request failed";
    const status =
      error instanceof GeminiApiError
        ? error.httpStatus
        : message.includes("GEMINI_API_KEY")
          ? 500
          : 502;
    return Response.json({ error: message }, { status });
  }
}