import type { SupabaseClient } from "@supabase/supabase-js";

import { MY_BOOKINGS_SELECT, parseMyBookingRows, type MyBooking } from "@/lib/bookings/my-bookings";
import { MY_REVIEWS_SELECT, parseMyReviewRows, type MyReview } from "@/lib/reviews/eligibility";
import { reviewBookingIdSchema } from "@/lib/reviews/schema";

export type MyReviewsResult =
  | Readonly<{ status: "ok"; reviews: ReadonlyMap<string, MyReview> }>
  | Readonly<{ status: "error" }>;

/**
 * Valoraciones del inquilino `guestId` (T12), en una sola consulta para toda
 * «Mis reservas» (sin N+1). `reviews` es de lectura pública: se filtra por
 * `guest_id`. Un fallo o una fila malformada es `error` (D-07).
 */
export async function fetchMyReviews(
  supabase: SupabaseClient,
  guestId: string,
): Promise<MyReviewsResult> {
  const { data, error } = await supabase
    .from("reviews")
    .select(MY_REVIEWS_SELECT)
    .eq("guest_id", guestId);
  if (error) {
    return { status: "error" };
  }
  const reviews = parseMyReviewRows(data);
  return reviews === null ? { status: "error" } : { status: "ok", reviews };
}

export type ReviewTargetResult =
  | Readonly<{ status: "ok"; booking: MyBooking; review: MyReview | null }>
  /** El id no es válido, la reserva no existe o no es suya. */
  | Readonly<{ status: "not_found" }>
  | Readonly<{ status: "error" }>;

/**
 * Reserva que se quiere valorar, con su casa y su valoración (si la tiene),
 * leídas con la sesión del inquilino. Se filtra por `guest_id` además de por
 * RLS (que también deja ver al anfitrión las reservas de sus casas).
 */
export async function fetchReviewTarget(
  supabase: SupabaseClient,
  guestId: string,
  rawBookingId: string,
): Promise<ReviewTargetResult> {
  const bookingId = reviewBookingIdSchema.safeParse(rawBookingId);
  if (!bookingId.success) {
    return { status: "not_found" };
  }

  const [bookingResponse, reviewResponse] = await Promise.all([
    supabase
      .from("bookings")
      .select(MY_BOOKINGS_SELECT)
      .eq("id", bookingId.data)
      .eq("guest_id", guestId)
      .maybeSingle(),
    supabase
      .from("reviews")
      .select(MY_REVIEWS_SELECT)
      .eq("booking_id", bookingId.data)
      .eq("guest_id", guestId),
  ]);

  if (bookingResponse.error || reviewResponse.error) {
    return { status: "error" };
  }
  if (bookingResponse.data === null) {
    return { status: "not_found" };
  }
  const bookings = parseMyBookingRows([bookingResponse.data]);
  const reviews = parseMyReviewRows(reviewResponse.data);
  const booking = bookings?.[0];
  if (booking === undefined || reviews === null) {
    return { status: "error" };
  }
  return { status: "ok", booking, review: reviews.get(booking.id) ?? null };
}
