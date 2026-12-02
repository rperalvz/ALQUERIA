import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { isValidHouseId } from "@/lib/houses/detail";

/** Casa del anfitrión con sus fotos, tal y como las gestiona su página. */
export type HousePhotosData = Readonly<{
  id: string;
  title: string;
  /** Fotos en orden de `position`: la primera es la portada. */
  photos: ReadonlyArray<Readonly<{ id: string; path: string; position: number }>>;
}>;

export type HousePhotosResult =
  | Readonly<{ status: "ok"; house: HousePhotosData }>
  | Readonly<{ status: "not_found" }>
  | Readonly<{ status: "error" }>;

const rowSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  house_photos: z.array(
    z.object({ id: z.string().min(1), path: z.string().min(1), position: z.number() }),
  ),
});

/** Convierte la fila de Supabase; `null` si no tiene el formato esperado. */
export function parseHousePhotosRow(row: unknown): HousePhotosData | null {
  const parsed = rowSchema.safeParse(row);
  if (!parsed.success) {
    return null;
  }
  const { id, title, house_photos } = parsed.data;
  // Mismo orden que la ficha (`sortPhotoPaths`): por position y, a igualdad, por ruta.
  const photos = [...house_photos].sort(
    (a, b) => a.position - b.position || a.path.localeCompare(b.path),
  );
  return { id, title, photos };
}

/**
 * Casa del anfitrión (`host_id` = él) con sus fotos. Un id que no es un UUID,
 * una casa inexistente o ajena es `not_found` (no se distingue, para no
 * revelar casas de otros); un fallo de la consulta, `error` (D-07).
 */
export async function fetchHousePhotos(
  supabase: SupabaseClient,
  hostId: string,
  houseId: string,
): Promise<HousePhotosResult> {
  if (!isValidHouseId(houseId)) {
    return { status: "not_found" };
  }
  const { data, error } = await supabase
    .from("houses")
    .select("id, title, house_photos(id, path, position)")
    .eq("id", houseId)
    .eq("host_id", hostId)
    .maybeSingle();
  if (error) {
    return { status: "error" };
  }
  if (data === null) {
    return { status: "not_found" };
  }
  const house = parseHousePhotosRow(data);
  return house === null ? { status: "error" } : { status: "ok", house };
}
