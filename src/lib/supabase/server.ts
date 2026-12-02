import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { getSupabaseEnv } from "@/lib/env";

/**
 * Cliente de Supabase para Server Components, Server Actions y Route Handlers.
 *
 * Crea un cliente nuevo en cada llamada: nunca se comparte entre peticiones.
 * Como lee `cookies()`, el componente que lo use es dinámico y, con
 * `cacheComponents`, debe renderizarse dentro de un `<Suspense>`.
 */
export async function createClient() {
  const { url, anonKey } = getSupabaseEnv();
  const cookieStore = await cookies();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Los Server Components no pueden escribir cookies. Es seguro
          // ignorarlo: el proxy (src/proxy.ts) ya refresca la sesión y
          // escribe las cookies en cada petición.
        }
      },
    },
  });
}
