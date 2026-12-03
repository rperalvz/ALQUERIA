import { z } from "zod";

import { isValidIsoDate } from "@/lib/dates";

/** Límites razonables para los filtros numéricos (evitan valores absurdos). */
export const MAX_GUESTS_FILTER = 50;
export const MAX_PRICE_FILTER = 100_000;
export const MAX_PROVINCE_LENGTH = 100;

/** Parámetros de la URL tal y como los entrega Next.js (`searchParams`). */
export type RawSearchParams = Readonly<Record<string, string | string[] | undefined>>;

export type StayDates = Readonly<{
  /** AAAA-MM-DD, primer día de la estancia. */
  checkIn: string;
  /** AAAA-MM-DD, día de salida (exclusivo, como en R-01). */
  checkOut: string;
}>;

/** Filtros ya validados del catálogo (SPEC sección 5). */
export type CatalogFilters = Readonly<{
  province: string | null;
  guests: number | null;
  /** Precio mínimo por noche; `null` = sin mínimo (el 0 equivale a «sin mínimo»). */
  minPrice: number | null;
  /** Precio máximo por noche; `null` = sin máximo. */
  maxPrice: number | null;
  pets: boolean;
  pool: boolean;
  wifi: boolean;
  dates: StayDates | null;
}>;

export type ParsedCatalogFilters = Readonly<{
  filters: CatalogFilters;
  /** Avisos legibles sobre parámetros ignorados por ser inválidos. */
  warnings: readonly string[];
}>;

export const EMPTY_FILTERS: CatalogFilters = {
  province: null,
  guests: null,
  minPrice: null,
  maxPrice: null,
  pets: false,
  pool: false,
  wifi: false,
  dates: null,
};

const provinceSchema = z.string().min(1).max(MAX_PROVINCE_LENGTH);

const guestsSchema = z
  .string()
  .regex(/^\d{1,3}$/)
  .transform(Number)
  .pipe(z.number().int().min(1).max(MAX_GUESTS_FILTER));

// Admite coma decimal (85,5) y hasta dos decimales, como `numeric(10, 2)`.
const priceSchema = z
  .string()
  .transform((value) => value.replace(",", "."))
  .pipe(z.string().regex(/^\d{1,6}(\.\d{1,2})?$/))
  .transform(Number)
  .pipe(z.number().positive().max(MAX_PRICE_FILTER));

// Mínimo: igual que el máximo pero admite 0 (los negativos no pasan la expresión regular).
const minPriceSchema = z
  .string()
  .transform((value) => value.replace(",", "."))
  .pipe(z.string().regex(/^\d{1,6}(\.\d{1,2})?$/))
  .transform(Number)
  .pipe(z.number().min(0).max(MAX_PRICE_FILTER));

const dateSchema = z.string().refine(isValidIsoDate);

type FlagValue = "on" | "off" | "invalid";

function parseFlag(value: string): FlagValue {
  if (["true", "1", "on"].includes(value.toLowerCase())) {
    return "on";
  }
  if (["false", "0", "off"].includes(value.toLowerCase())) {
    return "off";
  }
  return "invalid";
}

/** Primer valor de un parámetro, recortado; `undefined` si falta o está vacío. */
function readParam(raw: RawSearchParams, key: string): string | undefined {
  const value = raw[key];
  const first = Array.isArray(value) ? value[0] : value;
  const trimmed = first?.trim();
  return trimmed === undefined || trimmed === "" ? undefined : trimmed;
}

/**
 * Valida y normaliza los filtros de la URL (función pura).
 *
 * Cada parámetro se valida por separado: uno inválido se ignora y genera un
 * aviso, pero no impide aplicar los demás. Nunca lanza.
 *
 * @param raw   `searchParams` de la página.
 * @param today Fecha de hoy en Europe/Madrid (`AAAA-MM-DD`): `check_in` no
 *              puede ser anterior (R-02).
 */
export function parseCatalogFilters(raw: RawSearchParams, today: string): ParsedCatalogFilters {
  const warnings: string[] = [];

  let province: string | null = null;
  const provinceParam = readParam(raw, "province");
  if (provinceParam !== undefined) {
    const parsed = provinceSchema.safeParse(provinceParam);
    if (parsed.success) {
      province = parsed.data;
    } else {
      warnings.push("La provincia indicada no es válida y se ha ignorado.");
    }
  }

  let guests: number | null = null;
  const guestsParam = readParam(raw, "guests");
  if (guestsParam !== undefined) {
    const parsed = guestsSchema.safeParse(guestsParam);
    if (parsed.success) {
      guests = parsed.data;
    } else {
      warnings.push(
        `El número de personas debe ser un entero entre 1 y ${MAX_GUESTS_FILTER}; se ha ignorado.`,
      );
    }
  }

  const prices = parsePriceRange(readParam(raw, "min_price"), readParam(raw, "max_price"));
  warnings.push(...prices.warnings);

  const flags = {
    pets: false,
    pool: false,
    wifi: false,
  };
  for (const [key, label] of [
    ["pets", "mascotas"],
    ["pool", "piscina"],
    ["wifi", "wifi"],
  ] as const) {
    const param = readParam(raw, key);
    if (param === undefined) {
      continue;
    }
    const flag = parseFlag(param);
    if (flag === "on") {
      flags[key] = true;
    } else if (flag === "invalid") {
      warnings.push(`El filtro de ${label} tiene un valor no válido; se ha ignorado.`);
    }
  }

  const dates = parseStayDates(readParam(raw, "check_in"), readParam(raw, "check_out"), today);
  if (dates.warning !== null) {
    warnings.push(dates.warning);
  }

  return {
    filters: {
      province,
      guests,
      minPrice: prices.minPrice,
      maxPrice: prices.maxPrice,
      ...flags,
      dates: dates.dates,
    },
    warnings,
  };
}

/**
 * Rango de precio por noche (`min_price`, `max_price`). Cada límite se valida
 * por separado (inválido → se ignora con aviso) y cualquiera de los dos puede
 * faltar. Criterio del mínimo: vacío o 0 significan «sin mínimo» (`null`); no se
 * admiten negativos. Si ambos son válidos pero min > max se ignora el par
 * entero con un aviso (min = max sí es válido: un precio exacto).
 */
function parsePriceRange(
  minParam: string | undefined,
  maxParam: string | undefined,
): Readonly<{ minPrice: number | null; maxPrice: number | null; warnings: string[] }> {
  const warnings: string[] = [];

  let minPrice: number | null = null;
  if (minParam !== undefined) {
    const parsed = minPriceSchema.safeParse(minParam);
    if (parsed.success) {
      minPrice = parsed.data === 0 ? null : parsed.data;
    } else {
      warnings.push("El precio mínimo debe ser un número igual o mayor que 0; se ha ignorado.");
    }
  }

  let maxPrice: number | null = null;
  if (maxParam !== undefined) {
    const parsed = priceSchema.safeParse(maxParam);
    if (parsed.success) {
      maxPrice = parsed.data;
    } else {
      warnings.push("El precio máximo debe ser un número positivo; se ha ignorado.");
    }
  }

  if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) {
    warnings.push(
      "El precio mínimo no puede ser mayor que el máximo; se han ignorado los dos límites de precio.",
    );
    return { minPrice: null, maxPrice: null, warnings };
  }
  return { minPrice, maxPrice, warnings };
}

function parseStayDates(
  checkIn: string | undefined,
  checkOut: string | undefined,
  today: string,
): Readonly<{ dates: StayDates | null; warning: string | null }> {
  const ignore = (warning: string) => ({ dates: null, warning });

  if (checkIn === undefined && checkOut === undefined) {
    return { dates: null, warning: null };
  }
  if (checkIn === undefined || checkOut === undefined) {
    return ignore(
      "Para filtrar por disponibilidad indica la fecha de entrada y la de salida; se han ignorado las fechas.",
    );
  }
  if (!dateSchema.safeParse(checkIn).success || !dateSchema.safeParse(checkOut).success) {
    return ignore("Las fechas deben tener el formato AAAA-MM-DD y existir; se han ignorado.");
  }
  // AAAA-MM-DD se ordena igual como texto que como fecha.
  if (checkIn < today) {
    return ignore("La fecha de entrada no puede ser anterior a hoy; se han ignorado las fechas.");
  }
  if (checkOut <= checkIn) {
    return ignore(
      "La fecha de salida debe ser posterior a la de entrada; se han ignorado las fechas.",
    );
  }
  return { dates: { checkIn, checkOut }, warning: null };
}
