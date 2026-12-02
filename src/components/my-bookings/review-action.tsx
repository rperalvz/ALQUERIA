import Link from "next/link";

import { MyReviewSummary } from "@/components/review/my-review-summary";
import { stayRangeLabel, type MyBooking } from "@/lib/bookings/my-bookings";
import { reviewPagePath } from "@/lib/reviews/create";
import { reviewEligibility, type MyReview } from "@/lib/reviews/eligibility";

type ReviewActionProps = Readonly<{
  booking: MyBooking;
  /** Valoración de la reserva, o `undefined` si no tiene. */
  review: MyReview | undefined;
  /** Hoy en Europe/Madrid (AAAA-MM-DD). */
  today: string;
}>;

/**
 * Acción de valorar de una tarjeta de «Mis reservas» (T12):
 *   - confirmada, terminada y sin valoración → enlace «Valorar estancia»;
 *   - ya valorada → «Tu valoración: N★» y el comentario;
 *   - cancelada o sin terminar → nada (`null`).
 */
export function ReviewAction({ booking, review, today }: ReviewActionProps) {
  const eligibility = reviewEligibility(booking, review !== undefined, today);

  if (eligibility === "already-reviewed" && review !== undefined) {
    return (
      <p>
        <MyReviewSummary review={review} clampComment />
      </p>
    );
  }
  if (eligibility !== "eligible") {
    return null;
  }
  return (
    <Link
      href={reviewPagePath(booking.id)}
      className="inline-block rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
    >
      Valorar estancia
      <span className="sr-only">
        {" "}
        en {booking.houseTitle}, {stayRangeLabel(booking.checkIn, booking.checkOut)}
      </span>
    </Link>
  );
}
