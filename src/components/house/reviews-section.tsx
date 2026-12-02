import { RATING_VALUES, computeReviewStats, formatAverage, starShare } from "@/lib/reviews/stats";
import { formatReviewDate, type ReviewView } from "@/lib/reviews/reviews";

type ReviewsSectionProps = Readonly<{
  /** `null` si no se han podido leer las valoraciones (error, no "sin valoraciones"). */
  reviews: readonly ReviewView[] | null;
}>;

function starsLabel(rating: number): string {
  return `${rating} ${rating === 1 ? "estrella" : "estrellas"} de 5`;
}

/** Valoraciones de la casa: media, distribución 1★–5★ y lista (más recientes primero). */
export function ReviewsSection({ reviews }: ReviewsSectionProps) {
  return (
    <section aria-labelledby="reviews-title" className="flex flex-col gap-4">
      <h2 id="reviews-title" className="text-xl font-semibold text-stone-900">
        Valoraciones
      </h2>

      {reviews === null ? (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-4 text-red-800">
          No hemos podido cargar las valoraciones. Inténtalo de nuevo en unos minutos.
        </p>
      ) : reviews.length === 0 ? (
        <p role="status" className="rounded-md border border-stone-200 bg-white p-6 text-stone-700">
          Esta casa todavía no tiene valoraciones.
        </p>
      ) : (
        <ReviewsContent reviews={reviews} />
      )}
    </section>
  );
}

function ReviewsContent({ reviews }: Readonly<{ reviews: readonly ReviewView[] }>) {
  const stats = computeReviewStats(reviews.map((review) => review.rating));
  const average = formatAverage(stats.average);
  const ratingsDescending = [...RATING_VALUES].reverse();

  return (
    <>
      <div className="flex flex-col gap-4 rounded-lg border border-stone-200 bg-white p-4 sm:flex-row sm:items-center sm:gap-8">
        <p className="text-stone-900">
          <span className="text-4xl font-bold">{average}</span>{" "}
          <span className="text-stone-600">de 5</span>
          <span className="block text-sm text-stone-600">
            {stats.count} {stats.count === 1 ? "valoración" : "valoraciones"}
          </span>
        </p>

        <ul aria-label="Distribución de notas" className="flex flex-1 flex-col gap-1">
          {ratingsDescending.map((rating) => {
            const count = stats.distribution[rating];
            const share = starShare(count, stats.count);
            return (
              <li key={rating} className="flex items-center gap-2 text-sm text-stone-700">
                <span className="w-16 shrink-0">{rating} ★</span>
                <span aria-hidden="true" className="h-2 flex-1 overflow-hidden rounded-full bg-stone-200">
                  <span className="block h-full rounded-full bg-amber-500" style={{ width: `${share}%` }} />
                </span>
                <span className="w-24 shrink-0 text-right">
                  {count} {count === 1 ? "valoración" : "valoraciones"}
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      <ul className="flex flex-col gap-4">
        {reviews.map((review) => (
          <li key={review.id}>
            <article className="flex flex-col gap-1 rounded-lg border border-stone-200 bg-white p-4">
              <header className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-medium text-stone-900">{review.authorName}</p>
                <time dateTime={review.createdAt} className="text-sm text-stone-600">
                  {formatReviewDate(review.createdAt)}
                </time>
              </header>
              <p className="text-amber-600">
                <span aria-hidden="true">{"★".repeat(review.rating) + "☆".repeat(5 - review.rating)}</span>
                <span className="sr-only">{starsLabel(review.rating)}</span>
              </p>
              {review.comment.trim() === "" ? null : (
                <p className="whitespace-pre-line text-stone-700">{review.comment}</p>
              )}
            </article>
          </li>
        ))}
      </ul>
    </>
  );
}
