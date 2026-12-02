import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { GUEST_HOME_PATH } from "@/lib/auth/access";
import type { BookingUser } from "@/lib/bookings/access";
import { CANCEL_MESSAGES, cancelErrorMessage, type CancelMessages } from "@/lib/bookings/errors";
import { canCancel } from "@/lib/bookings/my-bookings";
import { isValidIsoDate, todayMadrid } from "@/lib/dates";

/**
 * Lógica de la Server Action de cancelar (T09), separada de Next.js para poder
 * testearla con un cliente de Supabase simulado.
 *
 * Orden: id válido (zod, D-03) → sesión y rol guest → la reserva es suya
 * (C-01) → sigue confirmada y su entrada es posterior a hoy en Madrid (C-02)
 * → `rpc("cancel_booking")`. Nunca se hace un UPDATE directo (C-05).
 *
 * Las comprobaciones previas solo dan un mensaje claro sin tocar la base de
 * datos: `cancel_booking` las vuelve a hacer (con bloqueo de fila) y es quien
 * garantiza C-01..C-04; sus errores se traducen con `cancelErrorMessage`.
 */

export const bookingIdSchema = z.guid();

export type CancelBookingDeps = Readonly<{
  supabase: SupabaseClient;
  /** Usuario de la petición (rol leído de `public.profiles`), o `null`. */
  user: BookingUser | null;
  /** Instante actual; "hoy" se calcula en Europe/Madrid a partir de él. */
  now: Date;
}>;

/** Datos del formulario tal y como llegan (sin validar). */
export type RawCancelForm = Readonly<{ bookingId?: unknown }>;

export type CancelBookingResult =
  | Readonly<{ status: "success"; bookingId: string }>
  | Readonly<{ status: "error"; message: string }>;

const CANCEL_CHECK_SELECT = "id, status, check_in";

const cancelCheckRowSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["confirmed", "cancelled"]),
  check_in: z.string().refine(isValidIsoDate),
});

function failure(message: string): CancelBookingResult {
  return { status: "error", message };
}

export async function cancelBooking(
  { supabase, user, now }: CancelBookingDeps,
  raw: RawCancelForm,
): Promise<CancelBookingResult> {
  const bookingId = bookingIdSchema.safeParse(raw.bookingId);
  if (!bookingId.success) {
    return failure(CANCEL_MESSAGES.notFound);
  }

  if (user === null) {
    return failure(CANCEL_MESSAGES.signInRequired);
  }
  if (user.role !== "guest") {
    return failure(CANCEL_MESSAGES.onlyGuests);
  }

  // C-01: solo reservas propias. Una ajena no aparece (filtro + RLS).
  const { data, error } = await supabase
    .from("bookings")
    .select(CANCEL_CHECK_SELECT)
    .eq("id", bookingId.data)
    .eq("guest_id", user.id)
    .maybeSingle();
  if (error) {
    return failure(cancelErrorMessage(error));
  }
  if (data === null) {
    return failure(CANCEL_MESSAGES.notFound);
  }
  const row = cancelCheckRowSchema.safeParse(data);
  if (!row.success) {
    return failure(CANCEL_MESSAGES.generic);
  }

  return cancelCheckedBooking(supabase, bookingId.data, row.data, now, CANCEL_MESSAGES);
}

/**
 * Última parte de cancelar, común al inquilino (T09) y al anfitrión (T10),
 * una vez comprobado que la reserva es suya o de una de sus casas (C-01):
 * C-02 (sigue confirmada y su entrada es posterior a hoy en Madrid) y después
 * `rpc("cancel_booking")`, la única vía de cambio (C-03, C-04, C-05).
 */
export async function cancelCheckedBooking(
  supabase: SupabaseClient,
  bookingId: string,
  row: Readonly<{ status: "confirmed" | "cancelled"; check_in: string }>,
  now: Date,
  messages: CancelMessages,
): Promise<CancelBookingResult> {
  // C-02
  if (row.status === "cancelled") {
    return failure(messages.alreadyCancelled);
  }
  if (!canCancel({ status: row.status, checkIn: row.check_in }, todayMadrid(now))) {
    return failure(messages.alreadyStarted);
  }

  // C-03, C-04 y C-05: la única vía de cambio es la función de la base de datos.
  const { error: rpcError } = await supabase.rpc("cancel_booking", { booking_id: bookingId });
  if (rpcError) {
    return failure(cancelErrorMessage(rpcError, messages));
  }
  return { status: "success", bookingId };
}

/** Parámetro de «Mis reservas» con la reserva recién cancelada. */
export const CANCELLED_PARAM = "cancelada";

/** URL a la que se vuelve tras cancelar, con el aviso de éxito. */
export function cancelledNoticePath(bookingId: string): string {
  return `${GUEST_HOME_PATH}?${CANCELLED_PARAM}=${encodeURIComponent(bookingId)}`;
}

/**
 * Id de la reserva recién cancelada leído de la URL, o `null` si falta o no
 * es un UUID. Solo decide si se muestra el aviso: la página comprueba además
 * que esa reserva está entre las canceladas por el usuario.
 */
export function parseCancelledParam(value: string | string[] | undefined): string | null {
  const parsed = bookingIdSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
