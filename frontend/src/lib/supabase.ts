import { createClient } from "@supabase/supabase-js";

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || "").trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || "").trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

if (!isSupabaseConfigured) {
  console.warn(
    "[Supabase] VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY is not defined. Authentication features require these environment variables."
  );
}

// Client for user authentication. Never uses service-role key.
// Uses a non-routable fallback only to prevent module-init crashes when Vite env vars are unset.
export const supabase = createClient(
  isSupabaseConfigured ? supabaseUrl : "https://unconfigured.supabase.invalid",
  isSupabaseConfigured ? supabaseAnonKey : "unconfigured-anon-key",
  {
    auth: {
      persistSession: isSupabaseConfigured,
      autoRefreshToken: isSupabaseConfigured,
      detectSessionInUrl: isSupabaseConfigured,
      storage: window.localStorage,
    },
  }
);
