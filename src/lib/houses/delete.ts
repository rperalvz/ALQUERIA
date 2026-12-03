import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { HOST_HOME_PATH } from "@/lib/auth/access";
import type { Role } from "@/lib/auth/roles";
import type { DbErrorLike } from "@/lib/bookings/errors";
import { PHOTOS_BUCKET } from "@/lib/catalog/houses";
import { fetchDeletableHouse } from "@/lib/houses/delete-queries";

/**
 * Lógica de la Server Action de eliminar casa (T18, H-03), separada de Next.js
 * para poder testearla con un cliente de Supabase simulado.
 *
 * H-03: solo el anfitrión dueño elimina su casa y solo si no tiene ninguna
 * reserva. La base de datos lo garantiza (política RLS de DELETE de `houses` y
 * `bookings.house_id ON DELETE RESTRICT`, que da 23503 con cualquier reserva,
 * también cancelada); la app lo comprueba antes para dar un mensaje claro y
 * traduce el 23503 por si una reserva aparece entre la comprobación y el borrado.
 *
 * Orden (sin migración, todo con la sesión del usuario, D-04):
 *   1. sesión y rol host → zod (D-03, id) → la casa es suya y no tiene reservas.
 *   2. Leer las rutas de sus fotos (`house_photos`).
 *   3. Borrar los objetos de Storage. Debe ir ANTES de borrar la casa: la
 *      política de DELETE de `storage.objects` comprueba contra `houses` que la
 *      carpeta es de una casa propia, así que sin la fila de la casa ya no se
 *      podrían borrar (y quedarían huérfanos). Si Storage falla con un error, no
 *      se borra nada.
 *   4. Borrar la casa (las filas de sus fotos caen en cascada; una casa sin reservas no puede tener valoraciones).
 *
 * Riesgo residual: si entre 1 y 4 alguien reserva la casa (carrera de
 * milisegundos), el paso 4 da 23503 y la casa sigue existiendo pero sin sus
 * archivos. Para no dejar filas apuntando a objetos que ya no existen, se borran
 * entonces las filas de `house_photos` (la casa queda «sin fotos») y se avisa al
 * anfitrión de que debe volver a subirlas. Es la elección que menos pierde: el
 * orden inverso (casa primero) dejaría siempre archivos huérfanos irrecuperables
 * con la sesión del usuario.
 */

/** Nombre del campo oculto con el id de la casa. */
export const DELETE_HOUSE_ID_FIELD = "houseId";

export const DELETE_MESSAGES = {
  signInRequired: "Inicia sesión con una cuenta de anfitrión para eliminar una casa.",
  onlyHosts: "Solo los anfitriones pueden eliminar sus casas. Entra con una cuenta de anfitrión.",
  houseNotFound: "No hemos encontrado esa casa entre las tuyas. Elige la casa desde «Tus casas».",
  hasBookings:
    "Esta casa tiene reservas (también las canceladas) y no se puede eliminar para conservar el historial.",
  forbidden: "No tienes permiso para eliminar esta casa: solo puede hacerlo su anfitrión.",
  sessionExpired: "Tu sesión ha caducado. Vuelve a iniciar sesión para eliminar la casa.",
  generic: "No se pudo eliminar la casa. Inténtalo de nuevo en unos minutos.",
  profileUnavailable: "No se pudo comprobar tu sesión. Recarga la página e inténtalo de nuevo.",
  loadFailed:
    "No hemos podido cargar la casa. Recarga la página o inténtalo de nuevo en unos minutos.",
  storageFailed:
    "No hemos podido borrar las fotos de la casa, así que no se ha eliminado nada. Inténtalo de nuevo en unos minutos.",
  photosLost:
    " Sus fotos ya se habían borrado del almacenamiento: vuelve a subirlas desde «Fotos».",
  photosMaybeLost:
    " Es posible que alguna de sus fotos ya se haya borrado: revísalas desde «Fotos».",
} as const;

export type DeleteUser = Readonly<{ id: string; role: Role }>;

export type DeleteHouseDeps = Readonly<{
  supabase: SupabaseClient;
  /** Usuario de la petición (rol leído de `public.profiles`), o `null`. */
  user: DeleteUser | null;
}>;

export type DeleteHouseResult =
  | Readonly<{
      status: "success";
      houseId: string;
      /** Algún objeto de Storage no se pudo borrar y queda sin usar. */
      orphan: boolean;
    }>
  | Readonly<{ status: "error"; message: string }>;

const houseIdSchema = z.guid();
const deletedRowsSchema = z.array(z.object({ id: z.string().min(1) }));
const photoPathsSchema = z.array(z.object({ path: z.string().min(1) }));

/** Violación de FOREIGN KEY: `bookings.house_id` es `ON DELETE RESTRICT`. */
const FOREIGN_KEY_VIOLATION = "23503";

/** Traduce el error de la base de datos al borrar la casa (D-07). */
export function deleteErrorMessage(error: DbErrorLike): string {
  switch (error.code) {
    case FOREIGN_KEY_VIOLATION:
      return DELETE_MESSAGES.hasBookings;
    case "42501":
      return DELETE_MESSAGES.forbidden;
    // PostgREST: JWT caducado o no válido.
    case "PGRST301":
    case "PGRST303":
      return DELETE_MESSAGES.sessionExpired;
    default:
      return DELETE_MESSAGES.generic;
  }
}

function failure(message: string): DeleteHouseResult {
  return { status: "error", message };
}

/**
 * Borra los objetos del bucket con la sesión del usuario en una sola petición.
 * @returns cuántos se han borrado, o `null` si la petición falla. Storage
 * responde sin error y sin el objeto cuando la política RLS lo impide o el
 * objeto no existe: eso solo se nota en el recuento.
 */
async function removeObjects(supabase: SupabaseClient, paths: string[]): Promise<number | null> {
  try {
    const { data, error } = await supabase.storage.from(PHOTOS_BUCKET).remove(paths);
    if (error) {
      return null;
    }
    return Array.isArray(data) ? data.length : 0;
  } catch {
    return null;
  }
}

/** Borra las filas de fotos de la casa (que ya no tienen archivo). `true` si se borraron. */
async function dropPhotoRows(supabase: SupabaseClient, houseId: string): Promise<boolean> {
  try {
    const { error } = await supabase.from("house_photos").delete().eq("house_id", houseId);
    return error === null;
  } catch {
    return false;
  }
}

export async function deleteHouse(
  { supabase, user }: DeleteHouseDeps,
  raw: Readonly<{ [DELETE_HOUSE_ID_FIELD]?: unknown }>,
): Promise<DeleteHouseResult> {
  // H-03 (comprobación previa con mensaje claro; la RLS lo vuelve a exigir).
  if (user === null) {
    return failure(DELETE_MESSAGES.signInRequired);
  }
  if (user.role !== "host") {
    return failure(DELETE_MESSAGES.onlyHosts);
  }

  // D-03: el id llega del navegador; solo se valida su formato.
  const parsedId = houseIdSchema.safeParse(raw[DELETE_HOUSE_ID_FIELD]);
  if (!parsedId.success) {
    return failure(DELETE_MESSAGES.houseNotFound);
  }
  const houseId = parsedId.data;

  const found = await fetchDeletableHouse(supabase, user.id, houseId);
  if (found.status === "error") {
    return failure(DELETE_MESSAGES.generic);
  }
  if (found.status === "not_found") {
    return failure(DELETE_MESSAGES.houseNotFound);
  }
  if (found.house.hasBookings) {
    return failure(DELETE_MESSAGES.hasBookings);
  }

  // Rutas de las fotos: salen de la base de datos, nunca del cliente.
  const { data: photoRows, error: photosError } = await supabase
    .from("house_photos")
    .select("path")
    .eq("house_id", houseId);
  const photos = photoPathsSchema.safeParse(photoRows);
  if (photosError || !photos.success) {
    return failure(DELETE_MESSAGES.generic);
  }
  const paths = [...new Set(photos.data.map((photo) => photo.path))];

  // Los objetos se borran mientras la casa sigue siendo del usuario (ver arriba).
  let removed = 0;
  if (paths.length > 0) {
    const count = await removeObjects(supabase, paths);
    if (count === null) {
      return failure(DELETE_MESSAGES.storageFailed);
    }
    removed = count;
  }

  const { data, error } = await supabase
    .from("houses")
    .delete()
    .eq("id", houseId)
    .eq("host_id", user.id)
    .select("id");

  if (error) {
    // La casa sigue existiendo: si ya se han borrado sus archivos, se avisa.
    const extra = await photosNotice(supabase, houseId, paths.length, removed);
    return failure(`${deleteErrorMessage(error)}${extra}`);
  }
  // La RLS no da error en una casa ajena: solo afecta a 0 filas (aquí, que otra
  // petición la ha eliminado ya; sus filas de fotos han caído en cascada).
  const deleted = deletedRowsSchema.safeParse(data);
  if (!deleted.success || deleted.data.length !== 1) {
    return failure(DELETE_MESSAGES.houseNotFound);
  }

  return { status: "success", houseId, orphan: removed < paths.length };
}

/**
 * Texto extra cuando el borrado de la casa falla pero ya se han borrado sus archivos.
 * Si se han borrado todos, quita también las filas de `house_photos` para que la
 * casa no muestre fotos rotas.
 */
async function photosNotice(
  supabase: SupabaseClient,
  houseId: string,
  expected: number,
  removed: number,
): Promise<string> {
  if (removed === 0) {
    return "";
  }
  if (removed < expected) {
    return DELETE_MESSAGES.photosMaybeLost;
  }
  return (await dropPhotoRows(supabase, houseId))
    ? DELETE_MESSAGES.photosLost
    : DELETE_MESSAGES.photosMaybeLost;
}

/** Página de confirmación de eliminar una casa del anfitrión. */
export function deleteHousePath(houseId: string): string {
  return `${HOST_HOME_PATH}/casas/${encodeURIComponent(houseId)}/eliminar`;
}

/** Parámetro del panel con el resultado de eliminar una casa. */
export const DELETED_PARAM = "eliminada";
export type DeletedNotice = "ok" | "huerfana";

/** URL a la que se vuelve tras eliminar, con el aviso de éxito (un flag, nunca texto libre). */
export function deletedNoticePath(orphan: boolean): string {
  const value: DeletedNotice = orphan ? "huerfana" : "ok";
  return `${HOST_HOME_PATH}?${DELETED_PARAM}=${value}`;
}

/** Aviso leído de la URL, o `null` si falta o no es uno de los valores válidos. */
export function parseDeletedParam(value: string | string[] | undefined): DeletedNotice | null {
  return value === "ok" || value === "huerfana" ? value : null;
}
