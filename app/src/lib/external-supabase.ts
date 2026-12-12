import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config";
let client: SupabaseClient | undefined;
// Only invoked after hydration or by the client-only protected layout.
export function getSupabase() {
  if (typeof window === "undefined") throw new Error("A conexão requer o navegador.");
  client ??= createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
  return client;
}
