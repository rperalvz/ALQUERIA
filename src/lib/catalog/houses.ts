import { z } from "zod";

/** Columnas de `houses` (y sus fotos) que necesita una tarjeta del catálogo. */
export const CATALOG_SELECT =
  "id, title, province, price_per_night, max_guests, bedrooms, pets_allowed, has_pool, has_wifi, created_at, house_photos(path, position)";

/** Bucket público de Supabase Storage donde están las fotos (SPEC sección 3). */
export const PHOTOS_BUCKET = "house-photos";

const houseRowSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  province: z.string(),
  price_per_night: z.coerce.number(),
  max_guests: z.number().int(),
  bedrooms: z.number().int(),
  pets_allowed: z.boolean(),
  has_pool: z.boolean(),
  has_wifi: z.boolean(),
  house_photos: z.array(z.object({ path: z.string().min(1), position: z.number() })),
});

/** Casa tal y como la muestra una tarjeta del catálogo. */
export type CatalogHouse = Readonly<{
  id: string;
  title: string;
  province: string;
  pricePerNight: number;
  maxGuests: number;
  bedrooms: number;
  petsAllowed: boolean;
  hasPool: boolean;
  hasWifi: boolean;
  /** Ruta de la foto principal en el bucket, o `null` si la casa no tiene fotos. */
  mainPhotoPath: string | null;
}>;

/** Ruta de la foto con la `position` más baja, o `null` si no hay ninguna. */
export function pickMainPhotoPath(
  photos: readonly Readonly<{ path: string; position: number }>[],
): string | null {
  let main: (typeof photos)[number] | null = null;
  for (const photo of photos) {
    if (main === null || photo.position < main.position) {
      main = photo;
    }
  }
  return main === null ? null : main.path;
}

/**
 * Convierte las filas devueltas por Supabase en casas del catálogo.
 * @returns `null` si alguna fila no tiene el formato esperado (se trata como error).
 */
export function parseHouseRows(rows: unknown): CatalogHouse[] | null {
  const parsed = z.array(houseRowSchema).safeParse(rows);
  if (!parsed.success) {
    return null;
  }
  return parsed.data.map((row) => ({
    id: row.id,
    title: row.title,
    province: row.province,
    pricePerNight: row.price_per_night,
    maxGuests: row.max_guests,
    bedrooms: row.bedrooms,
    petsAllowed: row.pets_allowed,
    hasPool: row.has_pool,
    hasWifi: row.has_wifi,
    mainPhotoPath: pickMainPhotoPath(row.house_photos),
  }));
}

/** Columnas de la consulta ligera que alimenta el histograma de precios. */
export const PRICE_SELECT = "id, price_per_night";

const priceRowSchema = z.object({
  id: z.string().min(1),
  price_per_night: z.coerce.number(),
});

/** Precio de una casa (con su id para poder descartar las no disponibles). */
export type HousePrice = Readonly<{ id: string; pricePerNight: number }>;

/** Filas de `PRICE_SELECT` → precios; `null` si el formato no es el esperado. */
export function parsePriceRows(rows: unknown): HousePrice[] | null {
  const parsed = z.array(priceRowSchema).safeParse(rows);
  if (!parsed.success) {
    return null;
  }
  return parsed.data.map((row) => ({ id: row.id, pricePerNight: row.price_per_night }));
}

/** URL pública de una foto del bucket (`<supabase>/storage/v1/object/public/...`). */
export function buildPhotoUrl(supabaseUrl: string, path: string): string {
  const base = supabaseUrl.replace(/\/+$/, "");
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  return `${base}/storage/v1/object/public/${PHOTOS_BUCKET}/${encodedPath}`;
}

const uuidListSchema = z.array(z.string().min(1));

/** Ids devueltos por `unavailable_house_ids`; `null` si el formato no es el esperado. */
export function parseUnavailableIds(data: unknown): Set<string> | null {
  const parsed = uuidListSchema.safeParse(data);
  return parsed.success ? new Set(parsed.data) : null;
}

/** Formatea un precio en euros (es-ES): 85 → "85 €", 85,5 → "85,50 €". */
export function formatPrice(value: number): string {
  const hasCents = !Number.isInteger(value);
  return new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(value);
}
