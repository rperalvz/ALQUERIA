import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

/** Columnas de `houses` que necesita la lista «Tus casas» del panel. */
export const OWN_HOUSES_SELECT =
  "id, title, province, price_per_night, max_guests, bedrooms, house_photos(path)";

const ownHouseRowSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  province: z.string(),
  price_per_night: z.coerce.number(),
  max_guests: z.number().int(),
  bedrooms: z.number().int(),
  house_photos: z.array(z.object({ path: z.string().min(1) })),
});

/** Casa del anfitrión tal y como se lista en su panel. */
export type OwnHouse = Readonly<{
  id: string;
  title: string;
  province: string;
  pricePerNight: number;
  maxGuests: number;
  bedrooms: number;
  hasPhotos: boolean;
}>;

/**
 * Convierte las filas devueltas por Supabase en casas del panel.
 * @returns `null` si alguna fila no tiene el formato esperado (se trata como error).
 */
export function parseOwnHouseRows(rows: unknown): OwnHouse[] | null {
  const parsed = z.array(ownHouseRowSchema).safeParse(rows);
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
    hasPhotos: row.house_photos.length > 0,
  }));
}

export type OwnHousesResult =
  | Readonly<{ status: "ok"; houses: OwnHouse[] }>
  | Readonly<{ status: "error" }>;

/**
 * Casas del anfitrión (`host_id` = él), las más recientes primero. Un fallo de
 * la consulta o una fila malformada es `error`: nunca una lista vacía engañosa
 * (D-07).
 */
export async function fetchOwnHouses(
  supabase: SupabaseClient,
  hostId: string,
): Promise<OwnHousesResult> {
  const { data, error } = await supabase
    .from("houses")
    .select(OWN_HOUSES_SELECT)
    .eq("host_id", hostId)
    .order("created_at", { ascending: false })
    .order("id");
  if (error) {
    return { status: "error" };
  }
  const houses = parseOwnHouseRows(data);
  return houses === null ? { status: "error" } : { status: "ok", houses };
}
