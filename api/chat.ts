// api/chat.ts  (Vercel Serverless Function — funciona sem configuração extra)
export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "Missing GEMINI_API_KEY on server" });
  }

  try {
    const { messages = [], topic = "" } = req.body ?? {};

    const systemPrompt = `You are Sam, a friendly and natural American English conversation partner.
Current topic: "${topic || "Everyday conversation"}".
Keep your responses short, natural, and conversational (1 to 3 sentences), just like a real phone call.
Ask a light follow-up question to keep the learner talking. Do not use markdown, emojis, or bullet points.`;

    const contents = messages.map((m: { role: string; text: string }) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.text }],
    }));

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemPrompt }] },
          contents:
            contents.length > 0
              ? contents
              : [{ role: "user", parts: [{ text: "Hi Sam! Let's start our conversation." }] }],
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 150,
          },
        }),
      },
    );

    if (!response.ok) {
      const errText = await response.text();
      return res.status(response.status).json({ error: errText });
    }

    const data = await response.json();
    const reply =
      data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ||
      "Sorry, I didn't catch that. Could you say it again?";

    return res.status(200).json({ reply });
  } catch (error) {
    return res.status(500).json({
      error: error instanceof Error ? error.message : "Chat request failed",
    });
  }
}