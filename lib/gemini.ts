import { GoogleGenAI } from "@google/genai";

/**
 * Gemini access with key rotation, retry and model fallback.
 *
 * Keys are read from GEMINI_API_KEY and GEMINI_API_KEY1 … GEMINI_API_KEY9
 * (plus the legacy API_KEY). Each request starts on a random key so load is
 * spread across them; when a key is rate limited (429), overloaded (5xx),
 * rejected (401/403) or the network fails, the next key is tried. If every
 * key fails for the primary model, the fallback model is tried the same way.
 */

const DEFAULT_FAST_MODEL = "gemini-3.5-flash-lite";
const DEFAULT_DEEP_MODEL = "gemini-3.8-flash";

const KEY_NAMES = ["GEMINI_API_KEY", ...Array.from({ length: 9 }, (_, i) => `GEMINI_API_KEY${i + 1}`), "API_KEY"];

/** Configured keys with the name of the variable each came from, duplicates removed. */
function keyEntries(): { name: string; key: string }[] {
  const seen = new Set<string>();
  const entries: { name: string; key: string }[] = [];
  for (const name of KEY_NAMES) {
    const key = process.env[name]?.trim();
    if (key && !seen.has(key)) {
      seen.add(key);
      entries.push({ name, key });
    }
  }
  return entries;
}

export function geminiKeys(): string[] {
  return keyEntries().map((entry) => entry.key);
}

/** Short, secret-free description of a Gemini error for the logs (which quota, which reason). */
export function describeError(error: unknown): string {
  const raw = error instanceof Error ? error.message : typeof error === "string" ? error : JSON.stringify(error ?? "");
  return (raw || "")
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, "[key]")
    .replace(/key=[^&\s"]+/gi, "key=[key]")
    .replace(/\s+/g, " ")
    .slice(0, 600);
}

export function hasGeminiKey(): boolean {
  return geminiKeys().length > 0;
}

/** Primary model for a request, honouring GEMINI_MODEL and GEMINI_REASONING_MODEL. */
export function primaryModel(deep: boolean): string {
  return deep
    ? process.env.GEMINI_REASONING_MODEL || process.env.GEMINI_MODEL || DEFAULT_DEEP_MODEL
    : process.env.GEMINI_MODEL || DEFAULT_FAST_MODEL;
}

/** Ordered list of models to try: the primary first, then the fallback if different. */
export function modelChain(deep: boolean): string[] {
  const primary = primaryModel(deep);
  const fallback = process.env.GEMINI_FALLBACK_MODEL || DEFAULT_FAST_MODEL;
  return primary === fallback ? [primary] : [primary, fallback];
}

export function errorStatus(error: unknown): number {
  if (error && typeof error === "object" && "status" in error) {
    const status = Number((error as { status: unknown }).status);
    return Number.isFinite(status) ? status : 0;
  }
  return 0;
}

/** Errors worth retrying with another key: quota, overload, auth on one key, network. */
export function isRetryable(error: unknown): boolean {
  if (error instanceof Error && error.name === "AbortError") return false;
  const status = errorStatus(error);
  return status === 0 || status === 401 || status === 403 || status === 408 || status === 429 || status >= 500;
}

/**
 * Errors that mean the model itself is unusable right now, so the next model
 * should be tried instead of the next key: bad request or unknown model, and
 * 503 "model is experiencing high demand", which affects every key equally.
 */
function isModelError(error: unknown): boolean {
  const status = errorStatus(error);
  return status === 400 || status === 404 || status === 503;
}

export type GeminiAttempt = { client: GoogleGenAI; model: string; key: number; keyName: string };

/** Every (model, key) pair in the order they should be tried. */
export function attemptPlan(deep: boolean): GeminiAttempt[] {
  const entries = keyEntries();
  if (!entries.length) return [];
  const offset = Math.floor(Math.random() * entries.length);
  const rotated = entries.map((_, i) => entries[(i + offset) % entries.length]);
  const clients = rotated.map(({ key }) => new GoogleGenAI({ apiKey: key }));
  return modelChain(deep).flatMap((model) =>
    clients.map((client, key) => ({ client, model, key, keyName: rotated[key].name })),
  );
}

/**
 * Run `task` against each (model, key) pair until one succeeds.
 * `shouldRetry` can veto a retry, e.g. once part of a streamed answer was sent.
 */
export async function withGemini<T>(
  deep: boolean,
  task: (attempt: GeminiAttempt) => Promise<T>,
  shouldRetry: (error: unknown) => boolean = () => true,
): Promise<{ value: T; model: string }> {
  const plan = attemptPlan(deep);
  if (!plan.length) throw new Error("مفتاح Gemini غير مضبوط.");
  let lastError: unknown;
  let skipModel: string | null = null;
  for (const attempt of plan) {
    if (attempt.model === skipModel) continue;
    try {
      return { value: await task(attempt), model: attempt.model };
    } catch (error) {
      lastError = error;
      if (!shouldRetry(error)) throw error;
      if (isModelError(error)) {
        skipModel = attempt.model;
        console.warn("gemini_model_unavailable", {
          model: attempt.model,
          keyName: attempt.keyName,
          status: errorStatus(error),
          detail: describeError(error),
        });
        continue;
      }
      if (!isRetryable(error)) throw error;
      console.warn("gemini_retry", {
        model: attempt.model,
        keyName: attempt.keyName,
        status: errorStatus(error),
        detail: describeError(error),
      });
    }
  }
  throw lastError;
}
