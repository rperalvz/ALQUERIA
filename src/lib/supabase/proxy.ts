import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { loginPathFor, requiredRoleForPath } from "@/lib/auth/access";
import { getSupabaseEnv } from "@/lib/env";

/**
 * Refresca la sesión de Supabase en cada petición y propaga las cookies
 * actualizadas tanto a la petición (para los Server Components) como a la
 * respuesta (para el navegador).
 *
 * Además, si un visitante sin sesión pide una zona privada, lo manda al login
 * con una redirección HTTP real. Es solo una optimización: la autorización
 * (incluido el rol, que se lee de public.profiles) la hace el servidor en cada
 * página con RoleGate.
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
  const { data } = await supabase.auth.getClaims();

  const { pathname, search } = request.nextUrl;
  if (!data && requiredRoleForPath(pathname) !== null) {
    const loginUrl = new URL(loginPathFor(`${pathname}${search}`), request.url);
    const redirect = NextResponse.redirect(loginUrl);
    // Conserva las cookies y cabeceras que haya escrito getClaims() (p. ej. al
    // borrar una sesión caducada).
    for (const cookie of response.cookies.getAll()) {
      redirect.cookies.set(cookie);
    }
    for (const header of ["cache-control", "expires", "pragma"]) {
      const value = response.headers.get(header);
      if (value !== null) {
        redirect.headers.set(header, value);
      }
    }
    return redirect;
  }

  return response;
}
