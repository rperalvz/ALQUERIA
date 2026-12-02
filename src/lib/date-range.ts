import { addDays, daysBetween, isValidIsoDate } from "@/lib/dates";

/**
 * Encadenado de fechas de entrada y salida (formulario de reserva y filtro de
 * disponibilidad del catálogo). Funciones puras sobre fechas `AAAA-MM-DD`.
 *
 * Es solo una ayuda de interfaz para que el selector de fechas no ofrezca
 * rangos imposibles: la validación real la hacen zod en el servidor y la base
 * de datos (R-02).
 */

/**
 * Primer día que se puede elegir como salida: el día siguiente a la entrada.
 * Si no hay entrada válida (o es anterior a hoy), el día siguiente a hoy.
 */
export function minCheckOut(checkIn: string, today: string): string {
  const base = isValidIsoDate(checkIn) && checkIn >= today ? checkIn : today;
  return addDays(base, 1);
}

/**
 * Último día que se puede elegir como salida con un máximo de noches, o
 * `undefined` si no hay límite o no hay entrada válida.
 */
export function maxCheckOut(checkIn: string, maxNights?: number): string | undefined {
  if (maxNights === undefined || !isValidIsoDate(checkIn)) {
    return undefined;
  }
  return addDays(checkIn, maxNights);
}

/**
 * Salida que debe quedar después de cambiar la entrada. Si la salida ya
 * elegida deja de ser posible (igual o anterior a la nueva entrada, o más allá
 * del máximo de noches), se vacía para que el usuario la vuelva a elegir; si
 * no, se mantiene. Con fechas vacías o no válidas no hay nada que comparar y
 * la salida se mantiene (la validará el servidor).
 */
export function reconcileCheckOut(checkIn: string, checkOut: string, maxNights?: number): string {
  if (!isValidIsoDate(checkIn) || !isValidIsoDate(checkOut)) {
    return checkOut;
  }
  const nights = daysBetween(checkIn, checkOut);
  if (nights <= 0) {
    return "";
  }
  if (maxNights !== undefined && nights > maxNights) {
    return "";
  }
  return checkOut;
}
