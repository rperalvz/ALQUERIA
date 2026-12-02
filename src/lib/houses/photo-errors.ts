import { MAX_PHOTOS_PER_HOUSE } from "@/lib/houses/photo-limits";

/**
 * Traducción de los errores de la subida y el borrado de fotos a mensajes
 * comprensibles (D-07). Vienen de tres sitios:
 *
 *   - La API de Storage (subir/borrar el objeto): `statusCode` o `status` HTTP
 *     (403 política RLS de `storage.objects`, 413 pasa del `file_size_limit`
 *     del bucket, 415 tipo no permitido, 409 el objeto ya existe, 401 sesión).
 *   - PostgREST (filas de `house_photos`): SQLSTATE 42501 (RLS de H-01),
 *     23505 (UNIQUE house_id + position), PGRST301/PGRST303 (JWT caducado).
 *   - La red: `fetch` falla con «Failed to fetch» (o similar).
 */
export const PHOTO_MESSAGES = {
  tooLarge: "La foto pesa demasiado (el máximo son 2 MB). Prueba con otra o con una de menor resolución.",
  wrongType: "Solo se admiten fotos JPEG, PNG o WebP.",
  unreadable: "No se ha podido leer la imagen. Comprueba que el archivo no esté dañado.",
  emptyFile: "El archivo está vacío.",
  inputTooBig: "El archivo es demasiado grande (el máximo son 30 MB).",
  cannotConvert:
    "Tu navegador no puede convertir la foto a WebP. Prueba con un navegador actualizado (Chrome, Firefox, Edge o Safari reciente).",
  cannotCompress:
    "No hemos conseguido reducir la foto por debajo de 2 MB. Prueba con otra o con una de menor resolución.",
  forbidden: "No tienes permiso para subir o borrar fotos de esta casa: solo puede hacerlo su anfitrión.",
  sessionExpired: "Tu sesión ha caducado. Vuelve a iniciar sesión e inténtalo de nuevo.",
  signInRequired: "Inicia sesión con una cuenta de anfitrión para gestionar las fotos.",
  onlyHosts: "Solo los anfitriones pueden gestionar las fotos de sus casas.",
  limitReached: `Esta casa ya tiene ${MAX_PHOTOS_PER_HOUSE} fotos, que es el máximo. Borra alguna para añadir otra.`,
  network: "No hemos podido conectar. Comprueba tu conexión e inténtalo de nuevo.",
  unconfirmed:
    "No hemos podido confirmar que la foto se haya guardado. Recarga la página para comprobarlo.",
  conflict: "Otra subida ha coincidido con esta. Inténtalo de nuevo.",
  duplicate: "Esa foto ya estaba subida. Inténtalo de nuevo.",
  invalidRequest: "Los datos de la foto no son válidos. Recarga la página e inténtalo de nuevo.",
  houseNotFound: "No hemos encontrado esa casa entre las tuyas.",
  photoNotFound: "Esa foto ya no existe. Recarga la página para ver las fotos actuales.",
  profileUnavailable: "No se pudo comprobar tu sesión. Recarga la página e inténtalo de nuevo.",
  generic: "No se pudo completar la operación con la foto. Inténtalo de nuevo en unos minutos.",
  orphanLeft:
    " Además, el archivo subido no se ha podido eliminar y puede quedar sin usar en el almacenamiento.",
} as const;

/** Forma mínima de los errores de Storage y de PostgREST. */
export type PhotoErrorLike = Readonly<{
  code?: string | undefined;
  message?: string | undefined;
  name?: string | undefined;
  status?: number | string | undefined;
  statusCode?: number | string | undefined;
}>;

const NETWORK_PATTERN = /failed to fetch|fetch failed|networkerror|network request|load failed|econn|timed? ?out/i;

/** Traduce el error de Storage o de la base de datos a un mensaje para el usuario. */
export function photoErrorMessage(error: PhotoErrorLike): string {
  const message = (error.message ?? "").toLowerCase();
  const http = String(error.statusCode ?? error.status ?? "");

  if (http === "413" || /exceeded the maximum allowed size|payload too large|too large/.test(message)) {
    return PHOTO_MESSAGES.tooLarge;
  }
  if (http === "415" || /mime type/.test(message)) {
    return PHOTO_MESSAGES.wrongType;
  }
  if (
    http === "401" ||
    error.code === "PGRST301" ||
    error.code === "PGRST303" ||
    /jwt|not authenticated/.test(message)
  ) {
    return PHOTO_MESSAGES.sessionExpired;
  }
  if (
    http === "403" ||
    error.code === "42501" ||
    /row-level security|unauthorized|not allowed/.test(message)
  ) {
    return PHOTO_MESSAGES.forbidden;
  }
  if (http === "409" || /already exists|duplicate/.test(message)) {
    return error.code === "23505" ? PHOTO_MESSAGES.conflict : PHOTO_MESSAGES.duplicate;
  }
  if (error.code === "23505") {
    return PHOTO_MESSAGES.conflict;
  }
  if (NETWORK_PATTERN.test(message)) {
    return PHOTO_MESSAGES.network;
  }
  return PHOTO_MESSAGES.generic;
}
