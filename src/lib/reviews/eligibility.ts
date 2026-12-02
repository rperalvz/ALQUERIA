import { z } from "zod";

import type { BookingStatus } from "@/lib/bookings/my-bookings";
import type { Rating } from "@/lib/reviews/stats";

/**
 * Quién puede valorar qué (T12, V-01, V-02). Funciones puras: "hoy" se inyecta
 * (`todayMadrid()`), igual que `public.today_madrid()` en la política RLS de
 * INSERT de `reviews`, que es la garantía real.
 */

/** Valoración propia de una reserva, tal y como la muestra «Mis reservas». */
export type MyReview = Readonly<{
  bookingId: string;
  rating: Rating;
  /** Puede ser cadena vacía (V-03 permite 0 caracteres). */
  comment: string;
}>;

/**
 * ¿Se puede valorar la reserva?
 *   - "eligible": confirmada, terminada (`check_out <= hoy`) y sin valoración.
 *   - "already-reviewed": ya tiene valoración (V-02).
 *   - "cancelled": cancelada (V-01).
 *   - "not-finished": confirmada pero aún no ha terminado (V-01).
 */
export type ReviewEligibility = "eligible" | "already-reviewed" | "cancelled" | "not-finished";

/**
 * V-01: solo una reserva confirmada cuya salida es hoy o anterior (en Madrid).
 * Si sale hoy ya se puede valorar; si sale mañana, todavía no. Las fechas
 * `AAAA-MM-DD` se comparan como texto (orden lexicográfico = cronológico).
 * V-02: una sola valoración por reserva.
 */
export function reviewEligibility(
  booking: Readonly<{ status: BookingStatus; checkOut: string }>,
  hasReview: boolean,
  today: string,
): ReviewEligibility {
  if (hasReview) {
    return "already-reviewed";
  }
  if (booking.status !== "confirmed") {
    return "cancelled";
  }
  return booking.checkOut <= today ? "eligible" : "not-finished";
}

/** Atajo de {@link reviewEligibility}: `true` solo si se puede valorar. */
export function canReview(
  booking: Readonly<{ status: BookingStatus; checkOut: string }>,
  hasReview: boolean,
  today: string,
): boolean {
  return reviewEligibility(booking, hasReview, today) === "eligible";
}

/** Columnas de las valoraciones propias que lee «Mis reservas». */
export const MY_REVIEWS_SELECT = "booking_id, rating, comment";

const myReviewRowSchema = z.object({
  booking_id: z.string().min(1),
  rating: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
  comment: z.string(),
});

/**
 * Convierte las filas de Supabase en un mapa reserva → valoración.
 * @returns `null` si alguna fila no tiene el formato esperado (error de lectura).
 */
export function parseMyReviewRows(rows: unknown): Map<string, MyReview> | null {
  const parsed = z.array(myReviewRowSchema).safeParse(rows);
  if (!parsed.success) {
    return null;
  }
  return new Map(
    parsed.data.map((row) => [
      row.booking_id,
      { bookingId: row.booking_id, rating: row.rating, comment: row.comment },
    ]),
  );
}

/** "3 estrellas de 5" / "1 estrella de 5". */
export function ratingLabel(rating: number): string {
  return `${rating} ${rating === 1 ? "estrella" : "estrellas"} de 5`;
}

/** "★★★☆☆". */
export function ratingStars(rating: Rating): string {
  return "★".repeat(rating) + "☆".repeat(5 - rating);
}
