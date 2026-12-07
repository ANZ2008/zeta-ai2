import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Daily AI budget per account, counted from zeta_usage over the last 24 hours.
 * Users can insert and read their own usage rows but cannot delete them (RLS),
 * so the count cannot be reset from the browser.
 * Override with the DAILY_AI_LIMIT environment variable.
 */
export function dailyAiLimit(): number {
  const value = Number(process.env.DAILY_AI_LIMIT);
  return Number.isInteger(value) && value > 0 ? value : 150;
}

export const DAILY_LIMIT_MESSAGE = "وصلت إلى الحد اليومي لاستخدام المساعد. يتجدد الرصيد خلال 24 ساعة من أول طلب.";

export async function dailyAiUsage(client: SupabaseClient, userId: string): Promise<number> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count, error } = await client
    .from("zeta_usage")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("created_at", since);
  if (error) throw new Error("تعذّر التحقق من حد الاستخدام. حاول لاحقًا.");
  return count ?? 0;
}

/** Throws DAILY_LIMIT_MESSAGE when the account has used its daily budget. */
export async function assertDailyQuota(client: SupabaseClient, userId: string): Promise<void> {
  if ((await dailyAiUsage(client, userId)) >= dailyAiLimit()) throw new Error(DAILY_LIMIT_MESSAGE);
}
