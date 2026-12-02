"use client";

import { useActionState } from "react";

import { FormMessage } from "@/components/auth/form-field";
import { submitReview } from "@/lib/reviews/actions";
import { ratingLabel, ratingStars } from "@/lib/reviews/eligibility";
import { EMPTY_REVIEW_VALUES, INITIAL_REVIEW_STATE } from "@/lib/reviews/form-state";
import { REVIEW_COMMENT_MAX_LENGTH } from "@/lib/reviews/schema";
import { RATING_VALUES } from "@/lib/reviews/stats";

type ReviewFormProps = Readonly<{
  bookingId: string;
}>;

const IDS = {
  ratingHint: "review-rating-hint",
  ratingError: "review-rating-error",
  comment: "review-comment",
  commentHint: "review-comment-hint",
  commentError: "review-comment-error",
  finalWarning: "review-final-warning",
} as const;

/**
 * Formulario de valorar una estancia (solo se renderiza si el servidor ha
 * decidido que se puede valorar). La nota son radios nativos dentro de un
 * `fieldset` con `legend`, así que funciona sin JavaScript y con teclado. Los
 * atributos `required`/`maxLength` son solo una ayuda: la Server Action valida
 * todo con zod y la base de datos garantiza V-01..V-03. Los campos son no
 * controlados y se rellenan con lo devuelto por la action (`values`) para no
 * perder lo escrito tras un error.
 */
export function ReviewForm({ bookingId }: ReviewFormProps) {
  const [state, formAction, pending] = useActionState(submitReview, INITIAL_REVIEW_STATE);
  const errors = state.status === "error" ? state.fieldErrors : {};
  const values = state.status === "error" ? state.values : EMPTY_REVIEW_VALUES;

  const ratingDescribedBy = [IDS.ratingHint, errors.rating ? IDS.ratingError : null]
    .filter(Boolean)
    .join(" ");
  const commentDescribedBy = [IDS.commentHint, errors.comment ? IDS.commentError : null]
    .filter(Boolean)
    .join(" ");

  return (
    <form action={formAction} noValidate className="flex flex-col gap-5">
      <FormMessage message={state.status === "error" ? state.message : null} />
      <input type="hidden" name="bookingId" value={bookingId} />

      <fieldset aria-describedby={ratingDescribedBy} className="flex flex-col gap-2">
        <legend className="text-sm font-medium text-stone-800">Nota</legend>
        <p id={IDS.ratingHint} className="text-xs text-stone-500">
          De 1 estrella (muy mala) a 5 estrellas (excelente).
        </p>
        <div className="flex flex-wrap gap-2">
          {RATING_VALUES.map((rating) => (
            <label
              key={rating}
              className="flex cursor-pointer items-center gap-2 rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-800 shadow-sm hover:bg-stone-50 has-checked:border-amber-500 has-checked:bg-amber-50 has-focus-visible:ring-2 has-focus-visible:ring-emerald-600/40"
            >
              <input
                type="radio"
                name="rating"
                value={rating}
                required
                defaultChecked={values.rating === String(rating)}
                className="accent-amber-600"
              />
              <span aria-hidden="true" className="text-amber-500">
                {ratingStars(rating)}
              </span>
              <span className="sr-only">{ratingLabel(rating)}</span>
              <span aria-hidden="true">{rating}</span>
            </label>
          ))}
        </div>
        {errors.rating ? (
          <p id={IDS.ratingError} className="text-sm text-red-700">
            {errors.rating}
          </p>
        ) : null}
      </fieldset>

      <div className="flex flex-col gap-1">
        <label htmlFor={IDS.comment} className="text-sm font-medium text-stone-800">
          Comentario (opcional)
        </label>
        <textarea
          id={IDS.comment}
          name="comment"
          rows={5}
          maxLength={REVIEW_COMMENT_MAX_LENGTH}
          defaultValue={values.comment}
          aria-invalid={errors.comment ? true : undefined}
          aria-describedby={commentDescribedBy}
          className="rounded-md border border-stone-300 bg-white px-3 py-2 text-stone-900 shadow-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 aria-[invalid=true]:border-red-500"
        />
        <p id={IDS.commentHint} className="text-xs text-stone-500">
          Cuenta qué te pareció la casa. Hasta {REVIEW_COMMENT_MAX_LENGTH} caracteres; será
          público en la ficha junto a tu nombre.
        </p>
        {errors.comment ? (
          <p id={IDS.commentError} className="text-sm text-red-700">
            {errors.comment}
          </p>
        ) : null}
      </div>

      <p
        id={IDS.finalWarning}
        className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950"
      >
        <strong>La valoración es definitiva:</strong> una vez enviada no se puede modificar ni
        borrar.
      </p>

      <button
        type="submit"
        disabled={pending}
        aria-describedby={IDS.finalWarning}
        className="self-start rounded-md bg-emerald-700 px-4 py-2 font-medium text-white hover:bg-emerald-800 disabled:cursor-wait disabled:opacity-70"
      >
        {pending ? "Enviando…" : "Enviar valoración"}
      </button>
    </form>
  );
}
