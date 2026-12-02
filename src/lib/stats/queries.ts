import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { toCents } from "@/lib/bookings/price";
import { isValidIsoDate } from "@/lib/dates";
import type { StatsBooking, StatsHouse, StatsReview } from "@/lib/stats/aggregate";
import { monthsDateRange } from "@/lib/stats/months";

/**
 * Lectura de los datos de las estadísticas del anfitrión (T13), con su sesión.
 * El cliente de Supabase se inyecta para poder testearla sin base de datos.
 */

export const STATS_HOUSES_SELECT = "id, title";
export const STATS_BOOKINGS_SELECT =
  "id, house_id, guest_id, check_in, check_out, total_price, status, cancelled_by";
export const STATS_REVIEWS_SELECT = "house_id, rating";

const housesSchema = z.array(z.object({ id: z.string().min(1), title: z.string() }));

/** Casas del anfitrión, o `null` si el formato no es el esperado. */
export function parseStatsHouseRows(rows: unknown): StatsHouse[] | null {
  const parsed = housesSchema.safeParse(rows);
  return parsed.success ? parsed.data.map((row) => ({ id: row.id, title: row.title })) : null;
}

const isoDate = z.string().refine(isValidIsoDate);

const bookingRowSchema = z
  .object({
    id: z.string().min(1),
    house_id: z.string().min(1),
    guest_id: z.string().min(1),
    check_in: isoDate,
    check_out: isoDate,
    total_price: z.coerce.number().nonnegative().finite(),
    status: z.enum(["confirmed", "cancelled"]),
    cancelled_by: z.string().min(1).nullable(),
  })
  .refine((row) => row.check_out > row.check_in);

/**
 * Reservas para las estadísticas.
 * @param houseIds Casas del anfitrión por las que se ha filtrado la consulta.
 * @returns `null` si alguna fila está malformada o es de una casa que no está
 * en `houseIds` (nunca se cuentan reservas ajenas).
 */
export function parseStatsBookingRows(
  rows: unknown,
  houseIds: ReadonlySet<string>,
): StatsBooking[] | null {
  const parsed = z.array(bookingRowSchema).safeParse(rows);
  if (!parsed.success || parsed.data.some((row) => !houseIds.has(row.house_id))) {
    return null;
  }
  return parsed.data.map((row) => ({
    id: row.id,
    houseId: row.house_id,
    guestId: row.guest_id,
    checkIn: row.check_in,
    checkOut: row.check_out,
    totalCents: toCents(row.total_price),
    status: row.status,
    cancelledBy: row.cancelled_by,
  }));
}

const reviewsSchema = z.array(
  z.object({ house_id: z.string().min(1), rating: z.number().int().min(1).max(5) }),
);

/** Valoraciones de las casas del anfitrión, o `null` si alguna no es válida o es ajena. */
export function parseStatsReviewRows(
  rows: unknown,
  houseIds: ReadonlySet<string>,
): StatsReview[] | null {
  const parsed = reviewsSchema.safeParse(rows);
  if (!parsed.success || parsed.data.some((row) => !houseIds.has(row.house_id))) {
    return null;
  }
  return parsed.data.map((row) => ({ houseId: row.house_id, rating: row.rating }));
}

/**
 * `true` si la consulta devolvió todas las filas. PostgREST corta las
 * respuestas en un máximo de filas (1000 en Supabase) sin dar error: con
 * `count: "exact"` se detecta y se trata como error, en lugar de mostrar
 * estadísticas incompletas como si fueran reales.
 */
function isComplete(rows: unknown, count: number | null): boolean {
  return count === null || (Array.isArray(rows) && rows.length >= count);
}

export type HostStatsData = Readonly<{
  houses: StatsHouse[];
  bookings: StatsBooking[];
  reviews: StatsReview[];
}>;

export type HostStatsDataResult =
  | Readonly<{ status: "error" }>
  /** El anfitrión aún no tiene casas. */
  | Readonly<{ status: "no-houses" }>
  | (Readonly<{ status: "ok" }> & HostStatsData);

/**
 * Datos de las estadísticas del anfitrión `hostId` para los `months` (los de
 * la gráfica, consecutivos y ordenados). Sin N+1, en dos pasos:
 *
 * 1. Sus casas (`houses.host_id = hostId`).
 * 2. En paralelo:
 *    - las reservas de esas casas (`house_id in (...)`, además de por RLS) que
 *      tienen alguna noche en la ventana de meses: `check_in < fin` y
 *      `check_out > inicio` (no se trae todo el histórico);
 *    - sus valoraciones (todo el histórico: la media no es por mes).
 *
 * Un fallo de cualquier consulta, una fila malformada o ajena, o una respuesta
 * incompleta es `error`: nunca se muestran estadísticas engañosas (D-07).
 */
export async function fetchHostStatsData(
  supabase: SupabaseClient,
  hostId: string,
  months: readonly string[],
): Promise<HostStatsDataResult> {
  const housesResponse = await supabase
    .from("houses")
    .select(STATS_HOUSES_SELECT)
    .eq("host_id", hostId)
    .order("title", { ascending: true })
    .order("id", { ascending: true });
  if (housesResponse.error) {
    return { status: "error" };
  }
  const houses = parseStatsHouseRows(housesResponse.data);
  if (houses === null) {
    return { status: "error" };
  }
  if (houses.length === 0) {
    return { status: "no-houses" };
  }

  const houseIds = houses.map((house) => house.id);
  const window = monthsDateRange(months);
  const [bookingsResponse, reviewsResponse] = await Promise.all([
    supabase
      .from("bookings")
      .select(STATS_BOOKINGS_SELECT, { count: "exact" })
      .in("house_id", houseIds)
      .lt("check_in", window.endExclusive)
      .gt("check_out", window.start)
      .order("check_in", { ascending: true }),
    supabase
      .from("reviews")
      .select(STATS_REVIEWS_SELECT, { count: "exact" })
      .in("house_id", houseIds),
  ]);
  if (
    bookingsResponse.error ||
    reviewsResponse.error ||
    !isComplete(bookingsResponse.data, bookingsResponse.count) ||
    !isComplete(reviewsResponse.data, reviewsResponse.count)
  ) {
    return { status: "error" };
  }

  const idSet = new Set(houseIds);
  const bookings = parseStatsBookingRows(bookingsResponse.data, idSet);
  const reviews = parseStatsReviewRows(reviewsResponse.data, idSet);
  if (bookings === null || reviews === null) {
    return { status: "error" };
  }
  return { status: "ok", houses, bookings, reviews };
}
