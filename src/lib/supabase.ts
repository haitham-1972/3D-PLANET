import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { config, isSupabaseOn } from "./config";

let client: SupabaseClient | null = null;
export function supabase(): SupabaseClient | null {
  if (!isSupabaseOn()) return null;
  if (!client) client = createClient(config.supabase.url, config.supabase.anonKey);
  return client;
}
