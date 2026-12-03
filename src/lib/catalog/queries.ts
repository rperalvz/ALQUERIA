import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import {
  buildHouseConditions,
  excludeUnavailable,
  type HouseCondition,
} from "@/lib/catalog/conditions";
import type { CatalogFilters } from "@/lib/catalog/filters";
import {
  CATALOG_SELECT,
  PRICE_SELECT,
  parseHouseRows,
  parsePriceRows,
  parseUnavailableIds,
  type CatalogHouse,
} from "@/lib/catalog/houses";

export type CatalogResult =
  | Readonly<{
      status: "ok";
      houses: CatalogHouse[];
      /**
       * Precios por noche de las casas que cumplen todos los filtros MENOS el de
       * precio (y están disponibles en las fechas): base del histograma. `null` si
       * no se pudieron leer (el catálogo sí; se omite el histograma).
       */
      priceSamples: number[] | null;
    }>
  | Readonly<{ status: "error" }>;

/** Consulta sobre `houses` con las condiciones de los filtros aplicadas. */
function housesQuery(
  supabase: SupabaseClient,
  select: string,
  conditions: readonly HouseCondition[],
) {
  let query = supabase.from("houses").select(select);
  for (const condition of conditions) {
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
  return query;
}

/**
 * Lee el catálogo aplicando los filtros (RLS: `houses` y `house_photos` son
 * públicas). Con fechas, pide a `public.unavailable_house_ids` las casas con
 * reservas confirmadas solapadas (un visitante no puede leer `bookings`) y las
 * excluye. Si cualquiera de las dos consultas falla devuelve `error`: nunca se
 * muestra un catálogo sin filtrar por disponibilidad como si estuviera filtrado.
 *
 * También devuelve los precios para el histograma: los de las casas que cumplen
 * todos los filtros salvo el de precio. Sin filtro de precio son los del propio
 * catálogo (sin consulta extra); con él se hace una consulta ligera
 * (`id, price_per_night`) y se descartan las no disponibles con el mismo
 * resultado del RPC. Si esa consulta falla, `priceSamples` es `null` (se omite
 * el histograma) pero el catálogo se muestra.
 */
export async function fetchCatalog(
  supabase: SupabaseClient,
  filters: CatalogFilters,
): Promise<CatalogResult> {
  const hasPriceFilter = filters.minPrice !== null || filters.maxPrice !== null;

  const [housesResult, pricesResult, unavailableResult] = await Promise.all([
    housesQuery(supabase, CATALOG_SELECT, buildHouseConditions(filters))
      .order("created_at", { ascending: false })
      .order("id"),
    hasPriceFilter
      ? housesQuery(supabase, PRICE_SELECT, buildHouseConditions(filters, { ignorePrice: true }))
      : Promise.resolve(null),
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

  let unavailable: Set<string> | null = null;
  if (unavailableResult !== null) {
    if (unavailableResult.error) {
      return { status: "error" };
    }
    unavailable = parseUnavailableIds(unavailableResult.data);
    if (unavailable === null) {
      return { status: "error" };
    }
  }
  const available = unavailable === null ? houses : excludeUnavailable(houses, unavailable);

  let priceSamples: number[] | null = null;
  if (pricesResult === null) {
    priceSamples = available.map((house) => house.pricePerNight);
  } else if (!pricesResult.error) {
    const prices = parsePriceRows(pricesResult.data);
    if (prices !== null) {
      priceSamples = (unavailable === null ? prices : excludeUnavailable(prices, unavailable)).map(
        (price) => price.pricePerNight,
      );
    }
  }

  return { status: "ok", houses: available, priceSamples };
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
