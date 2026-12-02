import { ratingLabel } from "@/lib/reviews/eligibility";
import type { MyReview } from "@/lib/reviews/eligibility";

type MyReviewSummaryProps = Readonly<{
  review: MyReview;
  /** Recorta el comentario a unas líneas (en las tarjetas de «Mis reservas»). */
  clampComment?: boolean;
}>;

/** «Tu valoración: 4★» y el comentario, si lo hay. */
export function MyReviewSummary({ review, clampComment = false }: MyReviewSummaryProps) {
  const comment = review.comment.trim();
  return (
    <span className="flex flex-col gap-1 text-sm text-stone-800">
      <span>
        <span className="font-medium">Tu valoración:</span> {review.rating}
        <span aria-hidden="true" className="text-amber-500">
          ★
        </span>
        <span className="sr-only"> ({ratingLabel(review.rating)})</span>
      </span>
      {comment === "" ? null : (
        <q
          className={`whitespace-pre-line text-stone-700 ${clampComment ? "line-clamp-3" : ""}`}
        >
          {comment}
        </q>
      )}
    </span>
  );
}
