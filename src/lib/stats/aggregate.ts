import { computeReviewStats, type ReviewStats } from "@/lib/reviews/stats";
import { allocateStayToMonth, overlapNights } from "@/lib/stats/allocation";
import { daysInMonth, monthEndExclusive, monthStart, monthsEndingAt } from "@/lib/stats/months";

/**
 * Estadísticas del panel del anfitrión (SPEC §6, T13). Funciones puras, sin
 * Supabase: reciben las casas, reservas y valoraciones ya leídas.
 *
 * Reglas:
 *   - Las reservas CANCELADAS no cuentan nunca para reservas confirmadas,
 *     noches ocupadas, ocupación ni ingresos; solo para la tasa de cancelación.
 *   - Una reserva «cae» en un mes si tiene al menos una noche en él (`[)`:
 *     la que termina el día 1 no cuenta en ese mes).
 *   - Noches e ingresos se reparten por noches (ver `allocation.ts`).
 *   - La valoración media es de todo el histórico, no del mes.
 */

export type BookingStatus = "confirmed" | "cancelled";

/** Reserva con los datos que necesitan las estadísticas. */
export type StatsBooking = Readonly<{
  id: string;
  houseId: string;
  guestId: string;
  checkIn: string;
  checkOut: string;
  /** `bookings.total_price` en céntimos. */
  totalCents: number;
  status: BookingStatus;
  /** Perfil que canceló, o `null`. */
  cancelledBy: string | null;
}>;

export type StatsHouse = Readonly<{ id: string; title: string }>;

export type StatsReview = Readonly<{ houseId: string; rating: number }>;

/** Quién canceló una reserva. */
export type Canceller = "guest" | "host" | "unknown";

/**
 * Quién canceló: el inquilino de la reserva, el anfitrión de la casa o
 * «desconocido» si `cancelled_by` es nulo o no es ninguno de los dos.
 */
export function whoCancelled(booking: StatsBooking, hostId: string): Canceller {
  if (booking.cancelledBy === null) {
    return "unknown";
  }
  if (booking.cancelledBy === booking.guestId) {
    return "guest";
  }
  return booking.cancelledBy === hostId ? "host" : "unknown";
}

export type CancellationStats = Readonly<{
  /** Reservas (confirmadas + canceladas) con al menos una noche en el mes. */
  total: number;
  cancelled: number;
  byGuest: number;
  byHost: number;
  byUnknown: number;
  /** `cancelled / total` (0–1), o `null` si no hay reservas («—»). */
  rate: number | null;
}>;

export type MonthMetrics = Readonly<{
  /** Reservas confirmadas con al menos una noche en el mes. */
  confirmedBookings: number;
  /** Noches de reservas confirmadas dentro del mes. */
  nights: number;
  /** Noches disponibles: días del mes × nº de casas. */
  capacityNights: number;
  /** `nights / capacityNights` (0–1), o `null` sin casas. */
  occupancy: number | null;
  /** Ingresos de las noches del mes, en céntimos. */
  revenueCents: number;
  cancellation: CancellationStats;
}>;

/** Cociente, o `null` si el denominador es 0 (nunca NaN ni Infinity). */
export function ratio(numerator: number, denominator: number): number | null {
  return denominator > 0 ? numerator / denominator : null;
}

/**
 * Métricas de un mes para un conjunto de reservas de `houseCount` casas del
 * anfitrión `hostId`.
 */
export function computeMonthMetrics(
  bookings: readonly StatsBooking[],
  month: string,
  houseCount: number,
  hostId: string,
): MonthMetrics {
  const start = monthStart(month);
  const end = monthEndExclusive(month);
  let confirmedBookings = 0;
  let nights = 0;
  let revenueCents = 0;
  let total = 0;
  let byGuest = 0;
  let byHost = 0;
  let byUnknown = 0;

  for (const booking of bookings) {
    if (overlapNights(booking.checkIn, booking.checkOut, start, end) === 0) {
      continue;
    }
    total += 1;
    if (booking.status === "confirmed") {
      const allocation = allocateStayToMonth(booking, month);
      confirmedBookings += 1;
      nights += allocation.nights;
      revenueCents += allocation.revenueCents;
      continue;
    }
    const canceller = whoCancelled(booking, hostId);
    if (canceller === "guest") {
      byGuest += 1;
    } else if (canceller === "host") {
      byHost += 1;
    } else {
      byUnknown += 1;
    }
  }

  const cancelled = byGuest + byHost + byUnknown;
  const capacityNights = daysInMonth(month) * houseCount;
  return {
    confirmedBookings,
    nights,
    capacityNights,
    occupancy: ratio(nights, capacityNights),
    revenueCents,
    cancellation: { total, cancelled, byGuest, byHost, byUnknown, rate: ratio(cancelled, total) },
  };
}

/** Un punto de la serie mensual (solo reservas confirmadas). */
export type MonthPoint = Readonly<{ month: string; nights: number; revenueCents: number }>;

/** Noches e ingresos de cada mes de `months` (las canceladas no cuentan). */
export function computeMonthlySeries(
  bookings: readonly StatsBooking[],
  months: readonly string[],
): MonthPoint[] {
  const confirmed = bookings.filter((booking) => booking.status === "confirmed");
  return months.map((month) => {
    let nights = 0;
    let revenueCents = 0;
    for (const booking of confirmed) {
      const allocation = allocateStayToMonth(booking, month);
      nights += allocation.nights;
      revenueCents += allocation.revenueCents;
    }
    return { month, nights, revenueCents };
  });
}

export type HouseStats = Readonly<{
  house: StatsHouse;
  metrics: MonthMetrics;
  /** Valoraciones de la casa (todo el histórico). */
  rating: ReviewStats;
}>;

export type HostStats = Readonly<{
  /** Mes seleccionado (`AAAA-MM`). */
  month: string;
  daysInMonth: number;
  /** Métricas del mes para todas las casas del anfitrión. */
  total: MonthMetrics;
  /** Valoraciones de todas sus casas (todo el histórico). */
  rating: ReviewStats;
  /** Desglose por casa, en el orden de `houses` (también las que no tienen reservas). */
  houses: HouseStats[];
  /** Serie de los meses que terminan en el seleccionado, del más antiguo al más reciente. */
  series: MonthPoint[];
}>;

/** Meses de la serie de la gráfica (los 12 que terminan en el seleccionado). */
export const SERIES_MONTHS = 12;

export type HostStatsInput = Readonly<{
  hostId: string;
  month: string;
  houses: readonly StatsHouse[];
  bookings: readonly StatsBooking[];
  reviews: readonly StatsReview[];
  seriesMonths?: number;
}>;

/**
 * Estadísticas del anfitrión para un mes: agregado de todas sus casas,
 * desglose por casa y serie mensual. Las reservas y valoraciones de casas que
 * no están en `houses` se ignoran (defensa en profundidad: nunca se mezclan
 * datos de casas ajenas).
 */
export function computeHostStats(input: HostStatsInput): HostStats {
  const houseIds = new Set(input.houses.map((house) => house.id));
  const bookings = input.bookings.filter((booking) => houseIds.has(booking.houseId));
  const reviews = input.reviews.filter((review) => houseIds.has(review.houseId));

  const houses = input.houses.map((house) => ({
    house,
    metrics: computeMonthMetrics(
      bookings.filter((booking) => booking.houseId === house.id),
      input.month,
      1,
      input.hostId,
    ),
    rating: computeReviewStats(
      reviews.filter((review) => review.houseId === house.id).map((review) => review.rating),
    ),
  }));

  return {
    month: input.month,
    daysInMonth: daysInMonth(input.month),
    total: computeMonthMetrics(bookings, input.month, input.houses.length, input.hostId),
    rating: computeReviewStats(reviews.map((review) => review.rating)),
    houses,
    series: computeMonthlySeries(
      bookings,
      monthsEndingAt(input.month, input.seriesMonths ?? SERIES_MONTHS),
    ),
  };
}
