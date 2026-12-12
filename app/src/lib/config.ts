export const SUPABASE_URL =
  import.meta.env["VITE_SUPABASE_URL"] ?? "https://mtvjhcvackcgcprnmgjr.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY =
  import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ??
  "sb_publishable_CDhHkJwT-pRzrWHhLYwfXg_1qJbJriW";
export const DISPOSITIVO_ID = "casa-1";
export const isConfigured =
  Boolean(SUPABASE_PUBLISHABLE_KEY) && !SUPABASE_PUBLISHABLE_KEY.includes("COLE_AQUI");
