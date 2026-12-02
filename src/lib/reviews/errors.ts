import type { DbErrorLike } from "@/lib/bookings/errors";
import { REVIEW_FIELD_MESSAGES, type ReviewField } from "@/lib/reviews/schema";

/**
 * Traducción de los errores al valorar una estancia a mensajes comprensibles
 * (D-07). Los SQLSTATE los lanzan las restricciones y la política RLS de
 * `public.reviews` (supabase/migrations/):
 *
 *   23505 → UNIQUE `reviews_booking_id_key` (V-02): ya está valorada.
 *   42501 → política RLS de INSERT (V-01): no es su reserva, está cancelada o
 *           aún no ha terminado.
 *   23514 → CHECK `reviews_rating_range` o `reviews_comment_length` (V-03).
 *   23503 → la reserva no existe (FK compuesta `reviews_booking_fkey`).
 */
export const REVIEW_MESSAGES = {
  alreadyReviewed:
    "Ya has valorado esta estancia. Cada reserva se valora una sola vez y la valoración no se puede modificar.",
  forbidden:
    "No puedes valorar esta reserva: solo se valoran estancias propias, confirmadas y que ya han terminado.",
  cancelled: "Esta reserva está cancelada, así que no se puede valorar.",
  notFinished: "Esta estancia todavía no ha terminado. Podrás valorarla a partir del día de salida.",
  notFound: "No hemos encontrado esa reserva entre las tuyas. Vuelve a «Mis reservas» y elige otra.",
  invalidReview: "La nota o el comentario no son válidos. Revísalos.",
  signInRequired: "Inicia sesión con tu cuenta de inquilino para valorar la estancia.",
  onlyGuests: "Solo los inquilinos pueden valorar sus estancias.",
  sessionExpired: "Tu sesión ha caducado. Vuelve a iniciar sesión para valorar la estancia.",
  profileUnavailable: "No se pudo comprobar tu sesión. Recarga la página e inténtalo de nuevo.",
  bookingLoadFailed: "No se pudo comprobar la reserva. Inténtalo de nuevo en unos minutos.",
  generic: "No se pudo guardar la valoración. Inténtalo de nuevo en unos minutos.",
} as const;

/** Mensaje para el usuario y, si se puede atribuir, el campo afectado. */
export type ReviewErrorResult = Readonly<{
  message: string;
  field?: ReviewField;
}>;

/** Traduce el error de la base de datos al insertar una valoración. */
export function reviewErrorMessage(error: DbErrorLike): ReviewErrorResult {
  const message = (error.message ?? "").toLowerCase();

  switch (error.code) {
    case "23505":
      return { message: REVIEW_MESSAGES.alreadyReviewed };
    case "42501":
      return { message: REVIEW_MESSAGES.forbidden };
    case "23514":
      if (message.includes("reviews_rating_range")) {
        return { field: "rating", message: REVIEW_FIELD_MESSAGES.ratingInvalid };
      }
      if (message.includes("reviews_comment_length")) {
        return { field: "comment", message: REVIEW_FIELD_MESSAGES.commentTooLong };
      }
      return { message: REVIEW_MESSAGES.invalidReview };
    case "23503":
      return { message: REVIEW_MESSAGES.notFound };
    // PostgREST: JWT caducado o no válido.
    case "PGRST301":
    case "PGRST303":
      return { message: REVIEW_MESSAGES.sessionExpired };
    default:
      return { message: REVIEW_MESSAGES.generic };
  }
}
