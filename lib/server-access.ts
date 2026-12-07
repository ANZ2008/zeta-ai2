import { createClient } from "@supabase/supabase-js";
import { supabaseUrl, supabaseKey } from "./supabase";
export async function authenticated(request: Request) {
  const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) throw new Error("AUTH");
  const client = createClient(supabaseUrl, supabaseKey, {
    global: { headers: { Authorization: "Bearer " + token } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const {
    data: { user },
    error,
  } = await client.auth.getUser(token);
  if (error || !user || user.is_anonymous) throw new Error("AUTH");
  return { client, user };
}
export function apiError(e: unknown) {
  const message = e instanceof Error ? e.message : "تعذّر إكمال العملية.";
  return Response.json(
    { error: message === "AUTH" ? "سجّل الدخول مجددًا." : message },
    { status: message === "AUTH" ? 401 : 400 },
  );
}
