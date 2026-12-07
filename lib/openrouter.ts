/**
 * OpenRouter fallback for chat, used only when every Gemini key has failed.
 *
 * Reads OPENROUTER_API_KEY. The model defaults to `openrouter/free`, which
 * picks one of OpenRouter's free models; override with OPENROUTER_MODEL.
 * Free models on OpenRouter have a small account-wide daily request cap, so
 * this is a safety net, not a replacement for a working Gemini quota.
 */

const ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";

export function hasOpenRouterKey(): boolean {
  return Boolean(process.env.OPENROUTER_API_KEY?.trim());
}

export function openRouterModel(): string {
  return process.env.OPENROUTER_MODEL?.trim() || "openrouter/free";
}

export class OpenRouterError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "OpenRouterError";
  }
}

export type OpenRouterUsage = { prompt_tokens?: number; completion_tokens?: number };

/**
 * Stream a chat completion. Calls `onText` for every piece of text and
 * resolves with the model that answered and its token usage.
 */
export async function streamOpenRouter(options: {
  system: string;
  input: string;
  signal: AbortSignal;
  onText: (text: string) => void;
  maxTokens?: number;
}): Promise<{ model: string; usage?: OpenRouterUsage }> {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) throw new OpenRouterError("OPENROUTER_API_KEY is not set", 0);
  const response = await fetch(ENDPOINT, {
    method: "POST",
    signal: options.signal,
    headers: {
      Authorization: "Bearer " + apiKey,
      "Content-Type": "application/json",
      "X-Title": "Zeta AI",
    },
    body: JSON.stringify({
      model: openRouterModel(),
      stream: true,
      max_tokens: options.maxTokens ?? 4096,
      messages: [
        { role: "system", content: options.system },
        { role: "user", content: options.input },
      ],
    }),
  });
  if (!response.ok || !response.body) {
    const detail = (await response.text().catch(() => "")).slice(0, 400);
    throw new OpenRouterError(detail || "OpenRouter request failed", response.status);
  }

  let model = openRouterModel();
  let usage: OpenRouterUsage | undefined;
  let received = false;
  let buffer = "";
  const decoder = new TextDecoder();
  const reader = response.body.getReader();

  const handleLine = (line: string) => {
    if (!line.startsWith("data:")) return; // comments such as ": OPENROUTER PROCESSING"
    const data = line.slice(5).trim();
    if (!data || data === "[DONE]") return;
    let chunk: {
      model?: string;
      usage?: OpenRouterUsage;
      error?: { message?: string; code?: number };
      choices?: { delta?: { content?: string | null } }[];
    };
    try {
      chunk = JSON.parse(data);
    } catch {
      return;
    }
    if (chunk.error) throw new OpenRouterError(chunk.error.message || "OpenRouter stream error", chunk.error.code ?? 0);
    if (chunk.model) model = chunk.model;
    if (chunk.usage) usage = chunk.usage;
    const text = chunk.choices?.[0]?.delta?.content;
    if (text) {
      received = true;
      options.onText(text);
    }
  };

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) handleLine(line.trim());
  }
  buffer += decoder.decode();
  if (buffer.trim()) handleLine(buffer.trim());
  if (!received) throw new OpenRouterError("empty_output", 0);
  return { model, usage };
}
