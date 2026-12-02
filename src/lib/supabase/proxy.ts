import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { getSupabaseEnv } from "@/lib/env";

/**
 * Refresca la sesión de Supabase en cada petición y propaga las cookies
 * actualizadas tanto a la petición (para los Server Components) como a la
 * respuesta (para el navegador).
 */
export async function updateSession(request: NextRequest): Promise<NextResponse> {
  const { url, anonKey } = getSupabaseEnv();
  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        // Cabeceras anti-caché: una respuesta con cookies de sesión no debe
        // quedar en la caché de un CDN.
        for (const [key, value] of Object.entries(headers)) {
          response.headers.set(key, value);
        }
      },
    },
  });

  // No pongas código entre createServerClient y getClaims(): getClaims()
  // valida el JWT y, si ha caducado, lo refresca (lo que dispara setAll).
  // Nunca uses getSession() para autorizar en el servidor.
  await supabase.auth.getClaims();

  return response;
}
