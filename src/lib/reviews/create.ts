import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { GUEST_HOME_PATH } from "@/lib/auth/access";
import { INVALID_FORM_MESSAGE, firstFieldErrors } from "@/lib/auth/form-state";
import type { BookingUser } from "@/lib/bookings/access";
import { isValidIsoDate, todayMadrid } from "@/lib/dates";
import { reviewEligibility } from "@/lib/reviews/eligibility";
import { REVIEW_MESSAGES, reviewErrorMessage } from "@/lib/reviews/errors";
import type { ReviewFormState, ReviewFormValues } from "@/lib/reviews/form-state";
import {
  REVIEW_FIELDS,
  reviewBookingIdSchema,
  reviewFormSchema,
  type ReviewField,
} from "@/lib/reviews/schema";

/**
 * Lógica de la Server Action de valorar (T12), separada de Next.js para poder
 * testearla con un cliente de Supabase simulado.
 *
 * Orden: id de la reserva válido (zod, D-03) → sesión y rol guest → nota y
 * comentario (zod, V-03) → la reserva es suya → está confirmada y terminada
 * con "hoy" en Europe/Madrid (V-01) y aún no tiene valoración (V-02) → INSERT.
 *
 * Las comprobaciones previas solo sirven para dar un mensaje claro: la base de
 * datos garantiza V-01 (política RLS de INSERT), V-02 (UNIQUE) y V-03 (CHECK),
 * y sus errores se traducen con `reviewErrorMessage`. El INSERT envía solo
 * `booking_id`, `rating` y `comment`: `house_id` y `guest_id` los fija el
 * trigger `reviews_10_fill_from_booking` a partir de la reserva.
 */

export type CreateReviewDeps = Readonly<{
  supabase: SupabaseClient;
  /** Usuario de la petición (rol leído de `public.profiles`), o `null`. */
  user: BookingUser | null;
  /** Instante actual; "hoy" se calcula en Europe/Madrid a partir de él. */
  now: Date;
}>;

/** Datos del formulario tal y como llegan (sin validar). */
export type RawReviewForm = Readonly<Partial<Record<"bookingId" | ReviewField, unknown>>>;

export type CreateReviewResult =
  | Readonly<{ status: "success"; bookingId: string; houseId: string }>
  | Extract<ReviewFormState, { status: "error" }>;

const BOOKING_CHECK_SELECT = "id, house_id, status, check_out";

const bookingCheckRowSchema = z.object({
  id: z.string().min(1),
  house_id: z.string().min(1),
  status: z.enum(["confirmed", "cancelled"]),
  check_out: z.string().refine(isValidIsoDate),
});

/** Lo escrito por el usuario, para devolverlo al formulario si hay errores. */
export function collectReviewValues(raw: RawReviewForm): ReviewFormValues {
  return {
    rating: typeof raw.rating === "string" ? raw.rating : "",
    comment: typeof raw.comment === "string" ? raw.comment : "",
  };
}

function failure(
  raw: RawReviewForm,
  message: string,
  fieldErrors: Partial<Record<ReviewField, string>> = {},
): CreateReviewResult {
  return { status: "error", message, fieldErrors, values: collectReviewValues(raw) };
}

/** Error al leer (reserva o valoración previa): sesión caducada o fallo genérico. */
function readFailure(raw: RawReviewForm, code: string | undefined): CreateReviewResult {
  return failure(
    raw,
    code === "PGRST301" || code === "PGRST303"
      ? REVIEW_MESSAGES.sessionExpired
      : REVIEW_MESSAGES.bookingLoadFailed,
  );
}

export async function createReview(
  { supabase, user, now }: CreateReviewDeps,
  raw: RawReviewForm,
): Promise<CreateReviewResult> {
  const bookingId = reviewBookingIdSchema.safeParse(raw.bookingId);
  if (!bookingId.success) {
    return failure(raw, REVIEW_MESSAGES.notFound);
  }

  if (user === null) {
    return failure(raw, REVIEW_MESSAGES.signInRequired);
  }
  if (user.role !== "guest") {
    return failure(raw, REVIEW_MESSAGES.onlyGuests);
  }

  // V-03
  const parsed = reviewFormSchema.safeParse(raw);
  if (!parsed.success) {
    return failure(raw, INVALID_FORM_MESSAGE, firstFieldErrors(parsed.error, REVIEW_FIELDS));
  }

  // V-01: solo reservas propias. Una ajena no aparece (filtro + RLS).
  const bookingResponse = await supabase
    .from("bookings")
    .select(BOOKING_CHECK_SELECT)
    .eq("id", bookingId.data)
    .eq("guest_id", user.id)
    .maybeSingle();
  if (bookingResponse.error) {
    return readFailure(raw, bookingResponse.error.code);
  }
  if (bookingResponse.data === null) {
    return failure(raw, REVIEW_MESSAGES.notFound);
  }
  const booking = bookingCheckRowSchema.safeParse(bookingResponse.data);
  if (!booking.success) {
    return failure(raw, REVIEW_MESSAGES.bookingLoadFailed);
  }

  // V-02 (comprobación previa; la garantía es el UNIQUE).
  const reviewResponse = await supabase
    .from("reviews")
    .select("id")
    .eq("booking_id", bookingId.data)
    .maybeSingle();
  if (reviewResponse.error) {
    return readFailure(raw, reviewResponse.error.code);
  }

  // V-01 y V-02 con "hoy" en Madrid.
  const eligibility = reviewEligibility(
    { status: booking.data.status, checkOut: booking.data.check_out },
    reviewResponse.data !== null,
    todayMadrid(now),
  );
  switch (eligibility) {
    case "already-reviewed":
      return failure(raw, REVIEW_MESSAGES.alreadyReviewed);
    case "cancelled":
      return failure(raw, REVIEW_MESSAGES.cancelled);
    case "not-finished":
      return failure(raw, REVIEW_MESSAGES.notFinished);
    case "eligible":
      break;
  }

  const { error } = await supabase.from("reviews").insert({
    booking_id: bookingId.data,
    rating: parsed.data.rating,
    comment: parsed.data.comment,
  });
  if (error) {
    const translated = reviewErrorMessage(error);
    return translated.field === undefined
      ? failure(raw, translated.message)
      : failure(raw, INVALID_FORM_MESSAGE, { [translated.field]: translated.message });
  }

  return { status: "success", bookingId: bookingId.data, houseId: booking.data.house_id };
}

/** Parámetro de «Mis reservas» con la reserva recién valorada. */
export const REVIEWED_PARAM = "valorada";

/** Página para valorar una reserva. */
export function reviewPagePath(bookingId: string): string {
  return `${GUEST_HOME_PATH}/${encodeURIComponent(bookingId)}/valorar`;
}

/** URL a la que se vuelve tras valorar, con el aviso de éxito. */
export function reviewedNoticePath(bookingId: string): string {
  return `${GUEST_HOME_PATH}?${REVIEWED_PARAM}=${encodeURIComponent(bookingId)}`;
}

/**
 * Id de la reserva recién valorada leído de la URL, o `null` si falta o no es
 * un UUID. Solo decide si se muestra el aviso: la página comprueba además que
 * esa reserva es suya y tiene valoración.
 */
export function parseReviewedParam(value: string | string[] | undefined): string | null {
  const parsed = reviewBookingIdSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
