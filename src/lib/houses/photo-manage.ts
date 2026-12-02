import type { SupabaseClient } from "@supabase/supabase-js";

import type { Role } from "@/lib/auth/roles";
import { PHOTOS_BUCKET } from "@/lib/catalog/houses";
import { PHOTO_MESSAGES, photoErrorMessage } from "@/lib/houses/photo-errors";
import { hasPhotoSlot, nextPhotoPosition } from "@/lib/houses/photo-position";
import { deletePhotoSchema, registerPhotoSchema } from "@/lib/houses/photo-schema";
import type { DeletePhotoResult, RegisterPhotoResult } from "@/lib/houses/photo-state";

/**
 * Lógica de las Server Actions de fotos (T14, H-01), separada de Next.js para
 * poder testearla con un cliente de Supabase simulado.
 *
 * El navegador sube el objeto a `house-photos/<house_id>/<uuid>.webp` con su
 * sesión (la política de `storage.objects` lo limita a carpetas de sus casas).
 * Después `registerPhoto` crea la fila de `house_photos`; si falla, borra el
 * objeto para no dejarlo huérfano. `deletePhoto` borra primero la fila (así
 * nunca queda una fila apuntando a un objeto inexistente) y después el objeto.
 * Todo con la sesión del usuario: la RLS de `house_photos` y de `storage.objects`
 * vuelve a garantizar H-01.
 */

export type PhotoUser = Readonly<{ id: string; role: Role }>;

export type PhotoDeps = Readonly<{
  supabase: SupabaseClient;
  /** Usuario de la petición (rol leído de `public.profiles`), o `null`. */
  user: PhotoUser | null;
  /** No se pudo leer el perfil (fallo de BD): se rechaza, pero limpiando el objeto subido. */
  profileUnavailable?: boolean;
}>;

/** Intentos al insertar la fila si otra subida ocupa la misma `position` a la vez. */
export const MAX_POSITION_ATTEMPTS = 3;

/** Violación de UNIQUE (house_id, position). */
const UNIQUE_VIOLATION = "23505";

/**
 * Borra un objeto del bucket con la sesión del usuario.
 * @returns `true` si se ha borrado. Storage responde sin error y sin objetos
 * cuando la política RLS lo impide o el objeto no existe: también es `false`.
 */
async function removeObject(supabase: SupabaseClient, path: string): Promise<boolean> {
  try {
    const { data, error } = await supabase.storage.from(PHOTOS_BUCKET).remove([path]);
    return error === null && Array.isArray(data) && data.length > 0;
  } catch {
    return false;
  }
}

/**
 * Borra el objeto subido tras un fallo, salvo que ya haya una fila de
 * `house_photos` con esa ruta (un reenvío o un registro duplicado): borrarlo
 * dejaría esa fila rota. Si no se puede comprobar, tampoco se borra.
 * @returns `true` si el objeto ya no queda sin usar (borrado o en uso).
 */
async function discardUnusedObject(supabase: SupabaseClient, path: string): Promise<boolean> {
  try {
    const { data, error } = await supabase.from("house_photos").select("id").eq("path", path);
    if (error) {
      return false;
    }
    if (Array.isArray(data) && data.length > 0) {
      return true;
    }
  } catch {
    return false;
  }
  return removeObject(supabase, path);
}

function failure(message: string) {
  return { status: "error", message } as const;
}

type OwnedHouse = "owned" | "not-owned" | "error";

async function checkOwnHouse(
  supabase: SupabaseClient,
  userId: string,
  houseId: string,
): Promise<OwnedHouse> {
  const { data, error } = await supabase
    .from("houses")
    .select("id")
    .eq("id", houseId)
    .eq("host_id", userId)
    .maybeSingle();
  if (error) {
    return "error";
  }
  return data === null ? "not-owned" : "owned";
}

/**
 * Registra en `house_photos` una foto que el navegador ya ha subido.
 *
 * Orden: zod (ruta exacta) → sesión y rol host → la casa es del usuario →
 * límite de fotos → INSERT con la siguiente `position`. Desde que la ruta es
 * válida, cualquier fallo borra el objeto subido, salvo que otra fila de
 * `house_photos` ya lo use (nunca debe quedar una fila rota).
 */
export async function registerPhoto(
  { supabase, user, profileUnavailable = false }: PhotoDeps,
  input: unknown,
): Promise<RegisterPhotoResult> {
  const parsed = registerPhotoSchema.safeParse(input);
  if (!parsed.success) {
    return failure(PHOTO_MESSAGES.invalidRequest);
  }
  const { houseId, path } = parsed.data;

  /** Falla con `message` y borra el objeto subido si nadie lo usa (avisando si no se puede). */
  const fail = async (message: string): Promise<RegisterPhotoResult> => {
    const handled = await discardUnusedObject(supabase, path);
    return failure(handled ? message : `${message}${PHOTO_MESSAGES.orphanLeft}`);
  };

  if (profileUnavailable) {
    return fail(PHOTO_MESSAGES.profileUnavailable);
  }
  if (user === null) {
    return fail(PHOTO_MESSAGES.signInRequired);
  }
  if (user.role !== "host") {
    return fail(PHOTO_MESSAGES.onlyHosts);
  }

  const owned = await checkOwnHouse(supabase, user.id, houseId);
  if (owned === "error") {
    return fail(PHOTO_MESSAGES.generic);
  }
  if (owned === "not-owned") {
    return fail(PHOTO_MESSAGES.houseNotFound);
  }

  for (let attempt = 1; attempt <= MAX_POSITION_ATTEMPTS; attempt += 1) {
    const { data: rows, error: readError } = await supabase
      .from("house_photos")
      .select("position")
      .eq("house_id", houseId);
    if (readError) {
      return fail(photoErrorMessage(readError));
    }
    const positions = (rows ?? []).flatMap((row: { position?: unknown }) =>
      typeof row.position === "number" ? [row.position] : [],
    );
    if (!hasPhotoSlot(positions.length)) {
      return fail(PHOTO_MESSAGES.limitReached);
    }

    const { error } = await supabase
      .from("house_photos")
      .insert({ house_id: houseId, path, position: nextPhotoPosition(positions) });
    if (!error) {
      return { status: "ok", houseId };
    }
    // Otra subida se quedó con esa posición entre la lectura y el INSERT.
    if (error.code === UNIQUE_VIOLATION && attempt < MAX_POSITION_ATTEMPTS) {
      continue;
    }
    return fail(photoErrorMessage(error));
  }
  return fail(PHOTO_MESSAGES.conflict);
}

/**
 * Borra una foto: la fila de `house_photos` y el objeto del bucket.
 *
 * La fila va primero: si falla el borrado del objeto queda un archivo sin usar
 * (`orphan: true`, la action avisa), nunca una fila rota.
 */
export async function deletePhoto(
  { supabase, user }: PhotoDeps,
  input: unknown,
): Promise<DeletePhotoResult> {
  const parsed = deletePhotoSchema.safeParse(input);
  if (!parsed.success) {
    return failure(PHOTO_MESSAGES.invalidRequest);
  }
  const { houseId, photoId } = parsed.data;

  if (user === null) {
    return failure(PHOTO_MESSAGES.signInRequired);
  }
  if (user.role !== "host") {
    return failure(PHOTO_MESSAGES.onlyHosts);
  }

  const owned = await checkOwnHouse(supabase, user.id, houseId);
  if (owned === "error") {
    return failure(PHOTO_MESSAGES.generic);
  }
  if (owned === "not-owned") {
    return failure(PHOTO_MESSAGES.houseNotFound);
  }

  // La ruta sale de la base de datos, nunca del cliente.
  const { data: photo, error: readError } = await supabase
    .from("house_photos")
    .select("path")
    .eq("id", photoId)
    .eq("house_id", houseId)
    .maybeSingle();
  if (readError) {
    return failure(photoErrorMessage(readError));
  }
  if (photo === null || typeof photo.path !== "string") {
    return failure(PHOTO_MESSAGES.photoNotFound);
  }

  const { data: deleted, error: deleteError } = await supabase
    .from("house_photos")
    .delete()
    .eq("id", photoId)
    .eq("house_id", houseId)
    .select("id");
  if (deleteError) {
    return failure(photoErrorMessage(deleteError));
  }
  if (!Array.isArray(deleted) || deleted.length === 0) {
    // La RLS no dejó borrarla (o ya la había borrado otra petición).
    return failure(PHOTO_MESSAGES.photoNotFound);
  }

  const removed = await removeObject(supabase, photo.path);
  return { status: "ok", houseId, orphan: !removed };
}
