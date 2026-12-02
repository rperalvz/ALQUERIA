import { createBrowserClient } from "@supabase/ssr";

import { getSupabaseEnv } from "@/lib/env";

/**
 * Cliente de Supabase para Client Components (navegador).
 *
 * Solo usa la clave anónima; la seguridad de los datos depende de RLS.
 * `createBrowserClient` reutiliza una única instancia en el navegador.
 */
export function createClient() {
  const { url, anonKey } = getSupabaseEnv();
  return createBrowserClient(url, anonKey);
}
