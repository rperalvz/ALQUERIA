import { z } from "zod";

import { YEAR_MONTH_PATTERN, addMonths } from "@/lib/stats/months";

/** Página de estadísticas del anfitrión (T13). */
export const HOST_STATS_PATH = "/anfitrion/estadisticas";

/** Parámetro de la URL con el mes elegido (`?mes=AAAA-MM`). */
export const MONTH_PARAM = "mes";

/** Años que se pueden consultar (evita fechas absurdas en la consulta). */
export const MIN_STATS_YEAR = 2000;
export const MAX_STATS_YEAR = 2100;

/** D-03: mes `AAAA-MM` existente y dentro de los años admitidos. */
export const monthParamSchema = z
  .string()
  .regex(YEAR_MONTH_PATTERN)
  .refine((value) => {
    const year = Number(value.slice(0, 4));
    return year >= MIN_STATS_YEAR && year <= MAX_STATS_YEAR;
  });

export type MonthSelection = Readonly<{
  /** Mes que se muestra (`AAAA-MM`). */
  month: string;
  /** `true` si `?mes=` venía con un valor no válido y se usa el mes actual. */
  invalid: boolean;
}>;

/**
 * Mes elegido en la URL. Sin parámetro (o vacío) es el mes actual; un valor
 * no válido (formato, mes 13, año fuera de rango, parámetro repetido) también
 * usa el mes actual, pero lo marca para avisar al usuario.
 */
export function parseMonthParam(
  value: string | string[] | undefined,
  currentMonth: string,
): MonthSelection {
  if (value === undefined || value === "") {
    return { month: currentMonth, invalid: false };
  }
  const parsed = monthParamSchema.safeParse(value);
  return parsed.success
    ? { month: parsed.data, invalid: false }
    : { month: currentMonth, invalid: true };
}

/** `true` si el mes se puede pedir por la URL (para no enlazar meses fuera de rango). */
export function isSelectableMonth(month: string): boolean {
  return monthParamSchema.safeParse(month).success;
}

/** Enlace a las estadísticas de un mes; el mes actual va sin parámetro. */
export function statsMonthHref(month: string, currentMonth: string): string {
  return month === currentMonth
    ? HOST_STATS_PATH
    : `${HOST_STATS_PATH}?${MONTH_PARAM}=${encodeURIComponent(month)}`;
}

/** Mes anterior y siguiente al elegido, o `null` si se salen del rango admitido. */
export function adjacentMonths(
  month: string,
): Readonly<{ previous: string | null; next: string | null }> {
  const previous = addMonths(month, -1);
  const next = addMonths(month, 1);
  return {
    previous: isSelectableMonth(previous) ? previous : null,
    next: isSelectableMonth(next) ? next : null,
  };
}
