import type { SupabaseClient } from "@supabase/supabase-js";
export async function recordUsage(
  client: SupabaseClient,
  userId: string,
  kind: string,
  model: string,
  duration: number,
  usage?: { promptTokenCount?: number; candidatesTokenCount?: number; cachedContentTokenCount?: number },
) {
  try {
    const { error } = await client
      .from("zeta_usage")
      .insert({
        user_id: userId,
        kind,
        model,
        input_tokens: Math.max(0, usage?.promptTokenCount || 0),
        output_tokens: Math.max(0, usage?.candidatesTokenCount || 0),
        cached_tokens: Math.max(0, usage?.cachedContentTokenCount || 0),
        duration_ms: Math.max(0, Math.round(duration)),
      });
    if (error) console.warn("usage_write_failed", { kind });
  } catch {
    console.warn("usage_write_failed", { kind });
  }
}
