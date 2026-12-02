import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { buildHouseConditions, excludeUnavailable } from "@/lib/catalog/conditions";
import type { CatalogFilters } from "@/lib/catalog/filters";
import {
  CATALOG_SELECT,
  parseHouseRows,
  parseUnavailableIds,
  type CatalogHouse,
} from "@/lib/catalog/houses";

export type CatalogResult =
  | Readonly<{ status: "ok"; houses: CatalogHouse[] }>
  | Readonly<{ status: "error" }>;

/**
 * Lee el catálogo aplicando los filtros (RLS: `houses` y `house_photos` son
 * públicas). Con fechas, pide a `public.unavailable_house_ids` las casas con
 * reservas confirmadas solapadas (un visitante no puede leer `bookings`) y las
 * excluye. Si cualquiera de las dos consultas falla devuelve `error`: nunca se
 * muestra un catálogo sin filtrar por disponibilidad como si estuviera filtrado.
 */
export async function fetchCatalog(
  supabase: SupabaseClient,
  filters: CatalogFilters,
): Promise<CatalogResult> {
  let query = supabase.from("houses").select(CATALOG_SELECT);
  for (const condition of buildHouseConditions(filters)) {
    switch (condition.op) {
      case "eq":
        query = query.eq(condition.column, condition.value);
        break;
      case "gte":
        query = query.gte(condition.column, condition.value);
        break;
      case "lte":
        query = query.lte(condition.column, condition.value);
        break;
    }
  }

  const [housesResult, unavailableResult] = await Promise.all([
    query.order("created_at", { ascending: false }).order("id"),
    filters.dates === null
      ? Promise.resolve(null)
      : supabase.rpc("unavailable_house_ids", {
          p_check_in: filters.dates.checkIn,
          p_check_out: filters.dates.checkOut,
        }),
  ]);

  if (housesResult.error) {
    return { status: "error" };
  }
  const houses = parseHouseRows(housesResult.data);
  if (houses === null) {
    return { status: "error" };
  }
  if (unavailableResult === null) {
    return { status: "ok", houses };
  }

  if (unavailableResult.error) {
    return { status: "error" };
  }
  const unavailable = parseUnavailableIds(unavailableResult.data);
  if (unavailable === null) {
    return { status: "error" };
  }
  return { status: "ok", houses: excludeUnavailable(houses, unavailable) };
}

export type ProvincesResult =
  | Readonly<{ status: "ok"; provinces: string[] }>
  | Readonly<{ status: "error" }>;

const provinceRowsSchema = z.array(z.object({ province: z.string() }));

/** Provincias distintas con alguna casa, ordenadas alfabéticamente (es). */
export function uniqueProvinces(rows: readonly Readonly<{ province: string }>[]): string[] {
  return [...new Set(rows.map((row) => row.province))].sort((a, b) =>
    a.localeCompare(b, "es"),
  );
}

/** Provincias para el desplegable del filtro. */
export async function fetchProvinces(supabase: SupabaseClient): Promise<ProvincesResult> {
  const { data, error } = await supabase.from("houses").select("province");
  if (error) {
    return { status: "error" };
  }
  const parsed = provinceRowsSchema.safeParse(data);
  if (!parsed.success) {
    return { status: "error" };
  }
  return { status: "ok", provinces: uniqueProvinces(parsed.data) };
}
