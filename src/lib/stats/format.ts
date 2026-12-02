import { formatAverage } from "@/lib/reviews/stats";
import { monthStart } from "@/lib/stats/months";

/** Formato es-ES de las estadísticas (funciones puras). */

/** Texto para un valor que no se puede calcular (p. ej. sin reservas). */
export const NO_VALUE = "—";

const EURO_FORMAT = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Céntimos enteros como euros con dos decimales ("1.234,50 €"). */
export function formatEuroCents(cents: number): string {
  // Se divide solo para mostrar: los cálculos se hacen en céntimos enteros.
  return EURO_FORMAT.format(cents / 100);
}

const PERCENT_FORMAT = new Intl.NumberFormat("es-ES", {
  style: "percent",
  maximumFractionDigits: 1,
});

/** Proporción 0–1 como porcentaje con hasta un decimal ("45,2 %"), o «—» si es `null`. */
export function formatPercent(value: number | null): string {
  return value === null ? NO_VALUE : PERCENT_FORMAT.format(value);
}

const INTEGER_FORMAT = new Intl.NumberFormat("es-ES");

/** Entero con separador de miles es-ES. */
export function formatCount(value: number): string {
  return INTEGER_FORMAT.format(value);
}

function monthDate(month: string): Date {
  return new Date(`${monthStart(month)}T00:00:00Z`);
}

// En UTC: un mes de calendario no debe desplazarse según la zona del servidor.
const MONTH_LONG_FORMAT = new Intl.DateTimeFormat("es-ES", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const MONTH_SHORT_FORMAT = new Intl.DateTimeFormat("es-ES", { month: "short", timeZone: "UTC" });

function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase("es-ES") + text.slice(1);
}

/** "Diciembre de 2026". */
export function formatMonthLong(month: string): string {
  return capitalize(MONTH_LONG_FORMAT.format(monthDate(month)));
}

/** Abreviatura del mes para el eje de la gráfica ("dic"). */
export function formatMonthShort(month: string): string {
  return MONTH_SHORT_FORMAT.format(monthDate(month)).replace(".", "");
}

/** "4,5 de 5 (3 valoraciones)", o "Sin valoraciones". */
export function formatRating(average: number | null, count: number): string {
  const formatted = formatAverage(average);
  if (formatted === null || count === 0) {
    return "Sin valoraciones";
  }
  return `${formatted} de 5 (${count} ${count === 1 ? "valoración" : "valoraciones"})`;
}
