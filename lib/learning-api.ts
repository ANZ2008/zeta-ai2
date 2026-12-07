import { getBrowserSupabase } from "./supabase";
export async function learningApi(url: string, body?: unknown) {
  const {
    data: { session },
  } = await getBrowserSupabase().auth.getSession();
  if (!session) throw new Error("انتهت الجلسة. أعد تسجيل الدخول.");
  const r = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + session.access_token,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const value = await r.json();
  if (!r.ok) throw new Error(value.error || "تعذّر الاتصال.");
  return value;
}
