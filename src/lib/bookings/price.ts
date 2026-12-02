import { formatPrice } from "@/lib/catalog/houses";
import { daysBetween, isValidIsoDate } from "@/lib/dates";

/**
 * Precio de una estancia (R-04): `total = noches × precio por noche`.
 *
 * Es la misma fórmula que aplica el trigger `bookings_30_compute_total_price`
 * en la base de datos, que es quien fija el precio real de la reserva. Aquí se
 * usa para la vista previa del formulario y para los tests.
 *
 * Los importes se manejan en CÉNTIMOS (enteros): `price_per_night` es
 * `numeric(10, 2)`, así que multiplicar céntimos enteros es exacto y coincide
 * con la aritmética `numeric` de Postgres (sin errores de coma flotante como
 * 0.1 × 3 = 0.30000000000000004).
 */

/**
 * Máximo de noches por reserva (validación de la app, no es una regla de SPEC).
 *
 * - Una casa rural se alquila por estancias, no como vivienda: 90 noches
 *   (unos 3 meses) cubre cualquier estancia razonable y evita que un error al
 *   elegir el año bloquee la casa durante años (R-01).
 * - Garantiza que el total cabe en `bookings.total_price numeric(12, 2)`
 *   incluso con el precio máximo de `numeric(10, 2)`:
 *   90 × 99 999 999,99 = 8 999 999 999,10 < 10¹⁰ (sin error 22003).
 */
export const MAX_NIGHTS = 90;

export type StayPrice = Readonly<{
  nights: number;
  pricePerNightCents: number;
  totalCents: number;
}>;

/**
 * Importe en euros (con, como mucho, 2 decimales) a céntimos enteros.
 * `Math.round` corrige la representación binaria (85.55 × 100 = 8554.999…).
 * @throws {RangeError} si el importe no es un número finito no negativo.
 */
export function toCents(euros: number): number {
  if (!Number.isFinite(euros) || euros < 0) {
    throw new RangeError(`Importe no válido: ${euros}`);
  }
  return Math.round(euros * 100);
}

/** Céntimos enteros a euros (solo para mostrar). */
export function fromCents(cents: number): number {
  return cents / 100;
}

/** Importe en céntimos con formato de moneda en castellano ("256,50 €"). */
export function formatCents(cents: number): string {
  return formatPrice(fromCents(cents));
}

/**
 * Noches entre la entrada y la salida (`AAAA-MM-DD`). La salida es exclusiva,
 * como el rango `[)` de R-01: del 10 al 13 son 3 noches.
 * @returns `null` si alguna fecha no es válida o la salida no es posterior.
 */
export function countNights(checkIn: string, checkOut: string): number | null {
  if (!isValidIsoDate(checkIn) || !isValidIsoDate(checkOut)) {
    return null;
  }
  const nights = daysBetween(checkIn, checkOut);
  return nights > 0 ? nights : null;
}

/** Total en céntimos de `nights` noches a `pricePerNight` euros (R-04). */
export function stayTotalCents(nights: number, pricePerNight: number): number {
  if (!Number.isInteger(nights) || nights < 1) {
    throw new RangeError(`Número de noches no válido: ${nights}`);
  }
  return nights * toCents(pricePerNight);
}

/**
 * Desglose de precio de una estancia, o `null` si las fechas no forman una
 * estancia válida (fechas inválidas o salida no posterior a la entrada).
 */
export function computeStayPrice(
  checkIn: string,
  checkOut: string,
  pricePerNight: number,
): StayPrice | null {
  const nights = countNights(checkIn, checkOut);
  if (nights === null) {
    return null;
  }
  return {
    nights,
    pricePerNightCents: toCents(pricePerNight),
    totalCents: stayTotalCents(nights, pricePerNight),
  };
}

/** "3 noches" / "1 noche". */
export function formatNights(nights: number): string {
  return `${nights} ${nights === 1 ? "noche" : "noches"}`;
}

/** "2 huéspedes" / "1 huésped". */
export function formatGuests(guests: number): string {
  return `${guests} ${guests === 1 ? "huésped" : "huéspedes"}`;
}

const STAY_DATE_FORMAT = new Intl.DateTimeFormat("es-ES", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/**
 * Fecha `AAAA-MM-DD` legible en castellano ("dom, 10 ene 2027"). Se formatea
 * en UTC porque es una fecha de calendario sin hora: así no se desplaza un día
 * según la zona horaria del servidor o del navegador. Si no es válida, se
 * devuelve tal cual.
 */
export function formatStayDate(value: string): string {
  if (!isValidIsoDate(value)) {
    return value;
  }
  return STAY_DATE_FORMAT.format(new Date(`${value}T00:00:00Z`));
}
