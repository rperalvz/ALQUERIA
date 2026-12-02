import { cache } from "react";

import { fetchOwnProfile } from "@/lib/auth/profile";
import type { Role } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";

/** Usuario con sesión, con el rol leído de `public.profiles`. */
export type CurrentUser = Readonly<{
  id: string;
  email: string | null;
  fullName: string;
  role: Role;
}>;

/** No se pudo leer el perfil (fallo de red o de base de datos). */
export class ProfileLoadError extends Error {
  constructor() {
    super("No se pudo cargar tu perfil. Inténtalo de nuevo en unos minutos.");
    this.name = "ProfileLoadError";
  }
}

/**
 * Usuario de la petición actual, o `null` si no hay sesión válida.
 *
 * - La identidad sale de `getClaims()`, que valida el JWT (nunca de
 *   `getSession()`, que no lo valida).
 * - El rol sale de `public.profiles`, nunca de `user_metadata` ni del JWT.
 * - `cache` lo deduplica dentro de una misma petición (cabecera, layout y
 *   página comparten la misma lectura).
 *
 * Lee cookies: quien lo use debe renderizarse dentro de un `<Suspense>`.
 *
 * @throws {ProfileLoadError} si la sesión es válida pero el perfil no se
 * puede leer por un fallo de la consulta.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data) {
    return null;
  }

  const userId = data.claims.sub;
  const result = await fetchOwnProfile(supabase, userId);
  if (result.status === "error") {
    throw new ProfileLoadError();
  }
  if (result.status === "missing") {
    // Sesión sin perfil (no debería ocurrir: lo crea handle_new_user). Sin rol
    // no se le concede acceso a nada privado.
    return null;
  }

  const email = data.claims.email;
  return {
    id: result.profile.id,
    email: typeof email === "string" ? email : null,
    fullName: result.profile.fullName,
    role: result.profile.role,
  };
});
