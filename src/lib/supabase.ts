import { createClient } from "@supabase/supabase-js";

const rawUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? "";
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? "";

function isValidSupabaseUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return (parsed.protocol === "https:" || parsed.protocol === "http:") && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export const supabaseConfigError = !rawUrl
  ? "Не задано VITE_SUPABASE_URL у налаштуваннях середовища."
  : !anonKey
    ? "Не задано VITE_SUPABASE_ANON_KEY у налаштуваннях середовища."
    : !isValidSupabaseUrl(rawUrl)
      ? "VITE_SUPABASE_URL має бути повною HTTP або HTTPS адресою проєкту Supabase."
      : null;

export const isSupabaseConfigured = supabaseConfigError === null;

export const supabase = isSupabaseConfigured
  ? createClient(rawUrl, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
