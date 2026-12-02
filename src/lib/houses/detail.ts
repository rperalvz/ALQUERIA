import { z } from "zod";

/** Columnas de `houses` (y sus fotos) que muestra la ficha de una casa. */
export const HOUSE_DETAIL_SELECT =
  "id, host_id, title, description, province, price_per_night, max_guests, bedrooms, pets_allowed, has_pool, has_wifi, house_photos(path, position)";

const houseIdSchema = z.guid();

/**
 * `true` si el texto tiene formato de UUID (8-4-4-4-12 hex, como acepta
 * Postgres). Evita enviar a la base de datos ids que harían fallar la consulta
 * (error 22P02) y permite responder 404 a `/casas/abc`.
 */
export function isValidHouseId(value: string): boolean {
  return houseIdSchema.safeParse(value).success;
}

const photoRowSchema = z.object({
  path: z.string().min(1),
  position: z.number(),
});

const houseDetailRowSchema = z.object({
  id: z.string().min(1),
  host_id: z.string().min(1),
  title: z.string(),
  description: z.string(),
  province: z.string(),
  price_per_night: z.coerce.number(),
  max_guests: z.number().int(),
  bedrooms: z.number().int(),
  pets_allowed: z.boolean(),
  has_pool: z.boolean(),
  has_wifi: z.boolean(),
  house_photos: z.array(photoRowSchema),
});

/** Casa tal y como la muestra su ficha. */
export type HouseDetail = Readonly<{
  id: string;
  hostId: string;
  title: string;
  description: string;
  province: string;
  pricePerNight: number;
  maxGuests: number;
  bedrooms: number;
  petsAllowed: boolean;
  hasPool: boolean;
  hasWifi: boolean;
  /** Rutas de las fotos en el bucket, ordenadas por `position`. Puede estar vacía. */
  photoPaths: string[];
}>;

/**
 * Rutas de las fotos ordenadas por `position` ascendente (la primera es la
 * principal). A igual `position` se ordena por ruta para que el resultado sea
 * estable. No modifica la entrada.
 */
export function sortPhotoPaths(
  photos: readonly Readonly<{ path: string; position: number }>[],
): string[] {
  return [...photos]
    .sort((a, b) => a.position - b.position || a.path.localeCompare(b.path))
    .map((photo) => photo.path);
}

/**
 * Convierte la fila devuelta por Supabase en una casa de la ficha.
 * @returns `null` si la fila no tiene el formato esperado (se trata como error).
 */
export function parseHouseDetailRow(row: unknown): HouseDetail | null {
  const parsed = houseDetailRowSchema.safeParse(row);
  if (!parsed.success) {
    return null;
  }
  const data = parsed.data;
  return {
    id: data.id,
    hostId: data.host_id,
    title: data.title,
    description: data.description,
    province: data.province,
    pricePerNight: data.price_per_night,
    maxGuests: data.max_guests,
    bedrooms: data.bedrooms,
    petsAllowed: data.pets_allowed,
    hasPool: data.has_pool,
    hasWifi: data.has_wifi,
    photoPaths: sortPhotoPaths(data.house_photos),
  };
}
