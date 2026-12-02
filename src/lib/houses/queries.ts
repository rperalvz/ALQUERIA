import type { SupabaseClient } from "@supabase/supabase-js";

import { HOUSE_DETAIL_SELECT, isValidHouseId, parseHouseDetailRow, type HouseDetail } from "@/lib/houses/detail";
import {
  REVIEWS_SELECT,
  parseProfileNames,
  parseReviewRows,
  type Review,
} from "@/lib/reviews/reviews";

export type HouseDetailResult =
  | Readonly<{ status: "ok"; house: HouseDetail }>
  | Readonly<{ status: "not_found" }>
  | Readonly<{ status: "error" }>;

/**
 * Lee una casa con sus fotos (RLS: `houses` y `house_photos` son públicas).
 * Un id que no es UUID o una casa inexistente es `not_found`; un fallo de la
 * consulta o una fila malformada es `error` (distinto del 404).
 */
export async function fetchHouseDetail(
  supabase: SupabaseClient,
  id: string,
): Promise<HouseDetailResult> {
  if (!isValidHouseId(id)) {
    return { status: "not_found" };
  }
  const { data, error } = await supabase
    .from("houses")
    .select(HOUSE_DETAIL_SELECT)
    .eq("id", id)
    .maybeSingle();

  if (error) {
    return { status: "error" };
  }
  if (data === null) {
    return { status: "not_found" };
  }
  const house = parseHouseDetailRow(data);
  return house === null ? { status: "error" } : { status: "ok", house };
}

export type HouseReviewsResult =
  | Readonly<{ status: "ok"; reviews: Review[] }>
  | Readonly<{ status: "error" }>;

/** Valoraciones de una casa (RLS: `reviews` es pública), más recientes primero. */
export async function fetchHouseReviews(
  supabase: SupabaseClient,
  houseId: string,
): Promise<HouseReviewsResult> {
  const { data, error } = await supabase
    .from("reviews")
    .select(REVIEWS_SELECT)
    .eq("house_id", houseId)
    .order("created_at", { ascending: false });

  if (error) {
    return { status: "error" };
  }
  const reviews = parseReviewRows(data);
  return reviews === null ? { status: "error" } : { status: "ok", reviews };
}

/**
 * Nombres visibles (anfitrión, autores) desde la vista `public.profile_names`
 * (P-01: `profiles` no es legible). Los nombres son decorativos: ante cualquier
 * fallo devuelve `null` y la ficha se muestra igualmente sin ellos.
 */
export async function fetchDisplayNames(
  supabase: SupabaseClient,
  ids: readonly string[],
): Promise<Map<string, string> | null> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) {
    return new Map();
  }
  const { data, error } = await supabase
    .from("profile_names")
    .select("id, full_name")
    .in("id", unique);

  return error ? null : parseProfileNames(data);
}
