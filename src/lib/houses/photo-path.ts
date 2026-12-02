import { HOST_HOME_PATH } from "@/lib/auth/access";

/**
 * Rutas de las fotos subidas (T14). Sin zod, para poder usarlas en el cliente.
 *
 * Los objetos del bucket `house-photos` se llaman `<house_id>/<uuid>.webp`; es
 * exactamente lo que permite la política de INSERT de `storage.objects`
 * (uuid en minúsculas, una sola carpeta, extensión `.webp`).
 */
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";

/** Captura la carpeta (id de la casa) y el nombre del archivo (uuid). */
export const PHOTO_PATH_PATTERN = new RegExp(`^(${UUID})/(${UUID})\\.webp$`);

/** Ruta de un objeto nuevo: `<houseId>/<fileId>.webp`. */
export function buildPhotoPath(houseId: string, fileId: string): string {
  return `${houseId}/${fileId}.webp`;
}

/** ¿Es `path` exactamente `<houseId>/<uuid>.webp` (comparando el id sin distinguir mayúsculas)? */
export function isPhotoPathOfHouse(houseId: string, path: string): boolean {
  const match = PHOTO_PATH_PATTERN.exec(path);
  return match !== null && match[1] === houseId.toLowerCase();
}

/** Página de fotos de una casa del anfitrión. */
export function housePhotosPath(houseId: string): string {
  return `${HOST_HOME_PATH}/casas/${encodeURIComponent(houseId)}/fotos`;
}

/** Parámetro con el resultado de un borrado (la action redirige con él). */
export const PHOTO_DELETED_PARAM = "borrada";
export type PhotoDeletedNotice = "ok" | "huerfana";

/** Página de fotos con el aviso de «foto borrada». */
export function photoDeletedPath(houseId: string, orphan: boolean): string {
  const value: PhotoDeletedNotice = orphan ? "huerfana" : "ok";
  return `${housePhotosPath(houseId)}?${PHOTO_DELETED_PARAM}=${value}`;
}

/** Aviso de borrado leído de la URL, o `null` si falta o no es válido. */
export function parsePhotoDeletedParam(
  value: string | string[] | undefined,
): PhotoDeletedNotice | null {
  return value === "ok" || value === "huerfana" ? value : null;
}
