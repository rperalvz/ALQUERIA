import { daysBetween } from "@/lib/dates";
import { monthEndExclusive, monthStart } from "@/lib/stats/months";

/**
 * Reparto de una estancia entre meses (funciones puras).
 *
 * NOCHES: una estancia `[check_in, check_out)` ocupa las noches de cada fecha
 * desde la entrada (incluida) hasta la salida (excluida). Cada noche cuenta en
 * el mes de su fecha, así que una reserva que cruza meses cuenta en cada mes
 * solo sus noches.
 *
 * INGRESOS (en céntimos, aritmética entera): la noche `i` (0, 1, …, N-1) de
 * una estancia de `N` noches y total `T` céntimos vale
 *
 *     floor(T·(i+1)/N) − floor(T·i/N)
 *
 * es decir, el total acumulado hasta una noche se redondea siempre hacia
 * abajo. Si `T` no es divisible entre `N`, las noches valen `floor(T/N)` o
 * `floor(T/N) + 1` céntimos y los céntimos sobrantes se reparten de forma
 * determinista y equilibrada a lo largo de la estancia (p. ej. 100 céntimos
 * en 3 noches: 33, 33, 34). Los ingresos de un tramo de noches `[a, b)` son
 * `floor(T·b/N) − floor(T·a/N)`: la suma de los tramos de todos los meses es
 * telescópica y da EXACTAMENTE `T`, sin perder ni inventar céntimos.
 *
 * Se calcula con `BigInt` para que `T·b` no pierda precisión con importes
 * grandes (`total_price` es `numeric(12, 2)`, hasta ~10¹² céntimos).
 */

export type Stay = Readonly<{
  /** Entrada `AAAA-MM-DD` (incluida). */
  checkIn: string;
  /** Salida `AAAA-MM-DD` (excluida). */
  checkOut: string;
  /** `bookings.total_price` en céntimos (entero ≥ 0). */
  totalCents: number;
}>;

export type MonthAllocation = Readonly<{
  /** Noches de la estancia que caen dentro del mes. */
  nights: number;
  /** Parte del total que corresponde a esas noches, en céntimos. */
  revenueCents: number;
}>;

/**
 * Noches comunes entre la estancia `[checkIn, checkOut)` y el rango de fechas
 * `[rangeStart, rangeEnd)`. 0 si no se solapan. Las fechas `AAAA-MM-DD` se
 * comparan como texto (el orden alfabético coincide con el cronológico).
 */
export function overlapNights(
  checkIn: string,
  checkOut: string,
  rangeStart: string,
  rangeEnd: string,
): number {
  const from = checkIn > rangeStart ? checkIn : rangeStart;
  const to = checkOut < rangeEnd ? checkOut : rangeEnd;
  return Math.max(0, daysBetween(from, to));
}

/**
 * Céntimos que corresponden a las noches `[fromNight, toNight)` de una
 * estancia de `totalNights` noches y `totalCents` céntimos (ver el reparto en
 * la cabecera del módulo).
 * @throws {RangeError} si algún valor no es un entero válido o el tramo se
 * sale de la estancia.
 */
export function revenueForNights(
  totalCents: number,
  totalNights: number,
  fromNight: number,
  toNight: number,
): number {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0) {
    throw new RangeError(`Importe no válido (céntimos): ${totalCents}`);
  }
  if (!Number.isInteger(totalNights) || totalNights < 1) {
    throw new RangeError(`Número de noches no válido: ${totalNights}`);
  }
  if (
    !Number.isInteger(fromNight) ||
    !Number.isInteger(toNight) ||
    fromNight < 0 ||
    toNight > totalNights ||
    fromNight > toNight
  ) {
    throw new RangeError(`Tramo de noches no válido: [${fromNight}, ${toNight})`);
  }
  const total = BigInt(totalCents);
  const nights = BigInt(totalNights);
  const cumulative = (night: number): bigint => (total * BigInt(night)) / nights;
  return Number(cumulative(toNight) - cumulative(fromNight));
}

/**
 * Noches e ingresos de una estancia que caen en el mes `AAAA-MM`.
 * @throws {RangeError} si la salida no es posterior a la entrada o el importe
 * no es válido.
 */
export function allocateStayToMonth(stay: Stay, month: string): MonthAllocation {
  const totalNights = daysBetween(stay.checkIn, stay.checkOut);
  if (totalNights < 1) {
    throw new RangeError(`Estancia no válida: ${stay.checkIn} → ${stay.checkOut}`);
  }
  const start = monthStart(month);
  const end = monthEndExclusive(month);
  const nights = overlapNights(stay.checkIn, stay.checkOut, start, end);
  if (nights === 0) {
    // Valida el importe también cuando la estancia no toca el mes.
    revenueForNights(stay.totalCents, totalNights, 0, 0);
    return { nights: 0, revenueCents: 0 };
  }
  const fromNight = Math.max(0, daysBetween(stay.checkIn, start));
  const toNight = fromNight + nights;
  return {
    nights,
    revenueCents: revenueForNights(stay.totalCents, totalNights, fromNight, toNight),
  };
}
