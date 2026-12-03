import type { CatalogFilters } from "@/lib/catalog/filters";

/** Columna de `public.houses` sobre la que filtra el catálogo. */
export type HouseColumn =
  | "province"
  | "max_guests"
  | "price_per_night"
  | "pets_allowed"
  | "has_pool"
  | "has_wifi";

export type HouseCondition =
  | Readonly<{ op: "eq"; column: "province"; value: string }>
  | Readonly<{ op: "eq"; column: "pets_allowed" | "has_pool" | "has_wifi"; value: true }>
  | Readonly<{ op: "gte"; column: "max_guests" | "price_per_night"; value: number }>
  | Readonly<{ op: "lte"; column: "price_per_night"; value: number }>;

/**
 * Condiciones SQL de los filtros que se resuelven en `houses` (función pura).
 * La disponibilidad por fechas no está aquí: necesita `unavailable_house_ids`.
 *
 * - provincia: igualdad exacta;
 * - personas: `max_guests >= n`;
 * - precio: `min <= price_per_night <= max` (cualquiera de los dos límites puede faltar);
 * - mascotas / piscina / wifi: solo filtran cuando se activan (`= true`).
 *
 * Con `ignorePrice` se omiten las condiciones de precio: es el conjunto de
 * casas sobre el que se calcula el histograma de precios.
 */
export function buildHouseConditions(
  filters: CatalogFilters,
  options: Readonly<{ ignorePrice?: boolean }> = {},
): readonly HouseCondition[] {
  const conditions: HouseCondition[] = [];
  if (filters.province !== null) {
    conditions.push({ op: "eq", column: "province", value: filters.province });
  }
  if (filters.guests !== null) {
    conditions.push({ op: "gte", column: "max_guests", value: filters.guests });
  }
  if (options.ignorePrice !== true) {
    if (filters.minPrice !== null) {
      conditions.push({ op: "gte", column: "price_per_night", value: filters.minPrice });
    }
    if (filters.maxPrice !== null) {
      conditions.push({ op: "lte", column: "price_per_night", value: filters.maxPrice });
    }
  }
  if (filters.pets) {
    conditions.push({ op: "eq", column: "pets_allowed", value: true });
  }
  if (filters.pool) {
    conditions.push({ op: "eq", column: "has_pool", value: true });
  }
  if (filters.wifi) {
    conditions.push({ op: "eq", column: "has_wifi", value: true });
  }
  return conditions;
}

/** Quita de la lista las casas cuyo id está en `unavailableIds` (función pura). */
export function excludeUnavailable<T extends Readonly<{ id: string }>>(
  houses: readonly T[],
  unavailableIds: ReadonlySet<string>,
): T[] {
  return houses.filter((house) => !unavailableIds.has(house.id));
}
