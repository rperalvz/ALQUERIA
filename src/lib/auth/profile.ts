import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { ROLES, type Role } from "@/lib/auth/roles";

/**
 * Perfil del usuario actual, leído SIEMPRE de `public.profiles` (nunca de
 * `user_metadata` ni del JWT, que el propio usuario puede modificar).
 *
 * Solo se lee el perfil propio: con la regla P-01 es la única fila de
 * `profiles` que un usuario autenticado puede ver.
 */
export type Profile = Readonly<{
  id: string;
  fullName: string;
  role: Role;
}>;

const profileRowSchema = z.object({
  id: z.string().min(1),
  full_name: z.string(),
  role: z.enum(ROLES),
});

/** Convierte una fila de `profiles` en un `Profile`, o `null` si no es válida. */
export function parseProfileRow(row: unknown): Profile | null {
  const parsed = profileRowSchema.safeParse(row);
  if (!parsed.success) {
    return null;
  }
  return {
    id: parsed.data.id,
    fullName: parsed.data.full_name,
    role: parsed.data.role,
  };
}

export type ProfileResult =
  | Readonly<{ status: "ok"; profile: Profile }>
  | Readonly<{ status: "missing" }>
  | Readonly<{ status: "error" }>;

/**
 * Lee el perfil propio con la sesión del cliente (RLS: solo `id = auth.uid()`).
 * "missing": no hay fila o no tiene un formato válido. "error": fallo de la
 * consulta (red, base de datos); quien llama decide qué mensaje mostrar.
 */
export async function fetchOwnProfile(
  supabase: SupabaseClient,
  userId: string,
): Promise<ProfileResult> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, role")
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    return { status: "error" };
  }
  const profile = parseProfileRow(data);
  return profile === null ? { status: "missing" } : { status: "ok", profile };
}
