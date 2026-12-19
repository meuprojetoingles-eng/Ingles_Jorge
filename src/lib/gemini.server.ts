/** Default for voice chat — 2.0 flash family was retired for new keys in 2026. */
const DEFAULT_MODEL = "gemini-2.5-flash-lite";

/** Tried when GEMINI_MODEL / default is missing, retired, or blocked for this API key. */
export const GEMINI_MODEL_FALLBACKS = [
  "gemini-2.5-flash-lite",
  "gemini-3.5-flash-lite",
  "gemini-3.5-flash",
  "gemini-2.5-flash",
] as const;

export type GeminiContent = {
  role: "user" | "model";
  parts: Array<{ text: string }>;
};

export function getGeminiApiKey(): string {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) throw new Error("GEMINI_API_KEY ausente no servidor");
  return key;
}

/** Chat and other server calls — override with GEMINI_MODEL on Vercel. */
export function getGeminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
}

/** Post-call scorecard — falls back to {@link getGeminiModel}. */
export function getGeminiScorecardModel(): string {
  return process.env.GEMINI_SCORECARD_MODEL?.trim() || getGeminiModel();
}

export class GeminiApiError extends Error {
  constructor(
    message: string,
    readonly httpStatus: number,
  ) {
    super(message);
    this.name = "GeminiApiError";
  }
}

export function formatGeminiApiError(status: number, body: string): string {
  let detail = body.trim();
  try {
    const parsed = JSON.parse(body) as { error?: { message?: string; status?: string } };
    if (parsed.error?.message) detail = parsed.error.message;
  } catch {
    // keep raw body
  }

  const lower = detail.toLowerCase();
  if (
    status === 404 ||
    lower.includes("not found") ||
    lower.includes("not supported") ||
    lower.includes("is not available")
  ) {
    return (
      "Modelo Gemini indisponível ou não encontrado. Na Vercel, defina GEMINI_MODEL " +
      `(por exemplo gemini-2.5-flash-lite ou gemini-3.5-flash-lite) e faça redeploy. Detalhe: ${detail}`
    );
  }
  if (status === 401 || status === 403 || lower.includes("api key") || lower.includes("permission")) {
    return "Chave da API Gemini inválida ou sem permissão. Configure GEMINI_API_KEY nos secrets do projeto.";
  }
  if (status === 429 || lower.includes("resource exhausted") || lower.includes("quota")) {
    return "Limite de uso da API Gemini atingido. Aguarde alguns minutos e tente de novo.";
  }
  if (status >= 500) {
    return `Serviço Gemini temporariamente indisponível (${status}). Tente novamente em instantes. Detalhe: ${detail}`;
  }
  return `Erro na API Gemini (${status}): ${detail}`;
}

function isModelUnavailableError(error: unknown): boolean {
  if (!(error instanceof GeminiApiError)) return false;
  const message = error.message.toLowerCase();
  return (
    message.includes("não encontrado") ||
    message.includes("not found") ||
    message.includes("not available") ||
    message.includes("not supported") ||
    message.includes("no longer available")
  );
}

function clientStatus(upstream: number): number {
  if (upstream === 429) return 429;
  if (upstream >= 400 && upstream < 500) return 502;
  if (upstream >= 500) return 502;
  return 502;
}

type GenerateOptions = {
  model?: string;
  systemInstruction?: string;
  contents: GeminiContent[];
  generationConfig?: Record<string, unknown>;
};

async function callGemini(
  model: string,
  apiKey: string,
  payload: Record<string, unknown>,
): Promise<{ text: string; raw: unknown }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify(payload),
    });
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : "falha de rede";
    throw new GeminiApiError(
      `Não foi possível contactar a API Gemini. Verifique GEMINI_API_KEY e a rede do servidor. Detalhe: ${detail}`,
      502,
    );
  }

  if (!response.ok) {
    const errText = await response.text();
    throw new GeminiApiError(formatGeminiApiError(response.status, errText), clientStatus(response.status));
  }

  const data = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("").trim() ?? "";
  return { text, raw: data };
}

export async function geminiGenerateContent(options: GenerateOptions): Promise<{ text: string; raw: unknown }> {
  const apiKey = getGeminiApiKey();
  const configured = options.model ?? getGeminiModel();
  const models = [configured, ...GEMINI_MODEL_FALLBACKS].filter((model, index, list) => list.indexOf(model) === index);

  const payload: Record<string, unknown> = {
    contents: options.contents,
    generationConfig: options.generationConfig ?? { temperature: 0.7 },
  };
  if (options.systemInstruction) {
    payload.system_instruction = { parts: [{ text: options.systemInstruction }] };
  }

  const failures: string[] = [];
  for (const model of models) {
    try {
      const result = await callGemini(model, apiKey, payload);
      if (model !== configured) {
        console.warn(`Gemini: usando ${model} (configurado: ${configured})`);
      }
      return result;
    } catch (error) {
      const detail = error instanceof Error ? error.message : "erro desconhecido";
      failures.push(`${model}: ${detail.split("\n")[0]}`);
      if (!isModelUnavailableError(error)) throw error;
    }
  }
  throw new GeminiApiError(
    `Nenhum modelo Gemini funcionou com esta chave. Tentados: ${models.join(", ")}. ` +
      `Defina GEMINI_MODEL (ex.: gemini-2.5-flash-lite) na Vercel. Últimos erros: ${failures.join(" | ")}`,
    502,
  );
}