/** Zona horaria con la que se decide "hoy" (misma que `public.today_madrid()`). */
export const BUSINESS_TIME_ZONE = "Europe/Madrid";

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Fecha de hoy en Europe/Madrid como `AAAA-MM-DD` (función pura: recibe el
 * instante). Coincide con `public.today_madrid()` de la base de datos.
 */
export function todayMadrid(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: BUSINESS_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const get = (type: "year" | "month" | "day"): string =>
    parts.find((part) => part.type === type)?.value ?? "";

  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** `true` si el texto es una fecha `AAAA-MM-DD` que existe en el calendario. */
export function isValidIsoDate(value: string): boolean {
  const match = ISO_DATE.exec(value);
  if (match === null) {
    return false;
  }
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

const MS_PER_DAY = 86_400_000;

/** Milisegundos UTC de una fecha `AAAA-MM-DD` válida (medianoche UTC). */
function isoDateToUtcMs(value: string): number {
  const [year, month, day] = value.split("-").map(Number);
  return Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1);
}

/**
 * Días de calendario de `from` a `to` (ambas `AAAA-MM-DD` válidas). Negativo si
 * `to` es anterior. Se calcula en UTC, así que el cambio de hora no influye.
 */
export function daysBetween(from: string, to: string): number {
  return Math.round((isoDateToUtcMs(to) - isoDateToUtcMs(from)) / MS_PER_DAY);
}

/** Suma `days` días (puede ser negativo) a una fecha `AAAA-MM-DD` válida. */
export function addDays(value: string, days: number): string {
  return new Date(isoDateToUtcMs(value) + days * MS_PER_DAY).toISOString().slice(0, 10);
}
