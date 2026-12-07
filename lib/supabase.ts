import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Publishable configuration: safe for browser use; database access is protected by RLS.
// Override these values through Vercel environment variables when moving projects.
export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://axcdjpenubovhgsmmxkr.supabase.co";
export const supabaseKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_h4neRRnNXVxXQ_2HzSXEUg_l1m4xWcX";
type WorkspaceRow = { user_id: string; payload: Record<string, unknown>; revision: number; updated_at: string };
type Database = {
  public: {
    Tables: {
      zeta_workspaces: {
        Row: WorkspaceRow;
        Insert: { user_id: string; payload?: Record<string, unknown>; revision?: number; updated_at?: string };
        Update: Partial<WorkspaceRow>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
let browserClient: SupabaseClient<Database> | undefined;
export function getBrowserSupabase() {
  return (browserClient ||= createClient<Database>(supabaseUrl, supabaseKey));
}
export function getServerSupabase() {
  return createClient<Database>(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
export function getUserSupabase(token: string) {
  return createClient(supabaseUrl, supabaseKey, {
    global: { headers: { Authorization: "Bearer " + token } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
