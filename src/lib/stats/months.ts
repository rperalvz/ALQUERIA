import { daysBetween, todayMadrid } from "@/lib/dates";

/**
 * Meses de calendario como texto `AAAA-MM` (funciones puras).
 *
 * Un mes se trata como el rango de fechas `[día 1, día 1 del mes siguiente)`,
 * igual que las estancias (`[check_in, check_out)`, R-01): así una noche cae
 * en el mes de su fecha de entrada y una reserva que termina el día 1 no
 * ocupa ninguna noche de ese mes.
 */

/** Mes `AAAA-MM` con el mes entre 01 y 12. */
export const YEAR_MONTH_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** `true` si el texto es un mes `AAAA-MM` bien formado. */
export function isYearMonth(value: string): boolean {
  return YEAR_MONTH_PATTERN.test(value);
}

function parseYearMonth(month: string): Readonly<{ year: number; month: number }> {
  const match = YEAR_MONTH_PATTERN.exec(month);
  if (match === null) {
    throw new RangeError(`Mes no válido (AAAA-MM): ${month}`);
  }
  return { year: Number(match[1]), month: Number(match[2]) };
}

/**
 * Suma `count` meses (puede ser negativo) a un mes `AAAA-MM`.
 * @throws {RangeError} si el mes no es válido o el resultado sale de 0000–9999.
 */
export function addMonths(month: string, count: number): string {
  const parsed = parseYearMonth(month);
  const index = parsed.year * 12 + (parsed.month - 1) + count;
  const year = Math.floor(index / 12);
  if (!Number.isInteger(count) || year < 0 || year > 9999) {
    throw new RangeError(`Mes fuera de rango: ${month} + ${count}`);
  }
  const monthNumber = index - year * 12 + 1;
  return `${String(year).padStart(4, "0")}-${String(monthNumber).padStart(2, "0")}`;
}

/** Primer día del mes (`AAAA-MM-01`), incluido en el mes. */
export function monthStart(month: string): string {
  parseYearMonth(month);
  return `${month}-01`;
}

/** Primer día del mes siguiente: fin EXCLUSIVO del mes. */
export function monthEndExclusive(month: string): string {
  return monthStart(addMonths(month, 1));
}

/** Días que tiene el mes (28–31; febrero bisiesto = 29). */
export function daysInMonth(month: string): number {
  return daysBetween(monthStart(month), monthEndExclusive(month));
}

/** Mes (`AAAA-MM`) en curso en Europe/Madrid, como `todayMadrid`. */
export function currentMonthMadrid(now: Date = new Date()): string {
  return todayMadrid(now).slice(0, 7);
}

/**
 * Los `count` meses que terminan en `lastMonth` (incluido), del más antiguo
 * al más reciente. Con `count = 12` y `2027-03`: de `2026-04` a `2027-03`.
 */
export function monthsEndingAt(lastMonth: string, count: number): string[] {
  if (!Number.isInteger(count) || count < 1) {
    throw new RangeError(`Número de meses no válido: ${count}`);
  }
  return Array.from({ length: count }, (_, index) => addMonths(lastMonth, index - count + 1));
}

/**
 * Fechas que abarca una lista de meses consecutivos (ordenada): del día 1 del
 * primero al día 1 del mes siguiente al último (exclusivo).
 */
export function monthsDateRange(
  months: readonly string[],
): Readonly<{ start: string; endExclusive: string }> {
  const first = months[0];
  const last = months[months.length - 1];
  if (first === undefined || last === undefined) {
    throw new RangeError("Se necesita al menos un mes");
  }
  return { start: monthStart(first), endExclusive: monthEndExclusive(last) };
}
