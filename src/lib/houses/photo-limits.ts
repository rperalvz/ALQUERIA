/**
 * Límites de la subida de fotos (T14). En un módulo aparte (sin zod ni
 * Supabase) para que el componente de cliente los use sin cargar nada más.
 *
 *   - Máximo de fotos por casa: tope de la app (no hay restricción en BD).
 *   - Lado mayor: 1280 px, igual que las fotos del seed.
 *   - Tamaño: 2 MB, el `file_size_limit` del bucket (migración
 *     20261203100000_storage_photo_policies.sql). El bucket también limita el
 *     tipo a `image/webp`.
 *   - Entrada: JPEG, PNG o WebP de hasta 30 MB (el navegador la decodifica en
 *     memoria; más suele ser un error o un archivo que se colgaría).
 */
export const MAX_PHOTOS_PER_HOUSE = 10;
export const PHOTO_MAX_DIMENSION = 1280;
export const PHOTO_MAX_BYTES = 2 * 1024 * 1024;
export const PHOTO_INPUT_MAX_BYTES = 30 * 1024 * 1024;
export const PHOTO_INPUT_TYPES: readonly string[] = ["image/jpeg", "image/png", "image/webp"];

/** Calidad WebP: se empieza por la primera y se baja si el resultado pasa de 2 MB. */
export const PHOTO_QUALITIES: readonly number[] = [0.8, 0.7, 0.6, 0.5, 0.4];

/** Valor del atributo `accept` del selector de archivos. */
export const PHOTO_ACCEPT = PHOTO_INPUT_TYPES.join(",");
