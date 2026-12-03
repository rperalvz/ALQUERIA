"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { GUEST_HOME_PATH, HOST_HOME_PATH } from "@/lib/auth/access";
import { getCurrentUser, type CurrentUser } from "@/lib/auth/current-user";
import { readFormFields } from "@/lib/auth/schemas";
import { cancelBooking, cancelledNoticePath } from "@/lib/bookings/cancel";
import { createBooking } from "@/lib/bookings/create";
import { cancelHostBooking, hostCancelledNoticePath } from "@/lib/bookings/host-cancel";
import { BOOKING_MESSAGES, CANCEL_MESSAGES, HOST_CANCEL_MESSAGES } from "@/lib/bookings/errors";
import type { BookingFormState, CancelBookingFormState } from "@/lib/bookings/form-state";
import { createClient } from "@/lib/supabase/server";

/**
 * Reservar una casa (T08). Se puede llamar directamente (es un endpoint
 * público), así que no confía en nada del cliente: comprueba sesión y rol en
 * el servidor y valida todo con zod (ver `createBooking`).
 *
 * Ignora el estado previo que envía `useActionState`.
 */
export async function bookHouse(
  _previous: BookingFormState,
  formData: FormData,
): Promise<BookingFormState> {
  const raw = readFormFields(formData, ["houseId", "checkIn", "checkOut", "guests"]);

  let user: CurrentUser | null;
  try {
    user = await getCurrentUser();
  } catch {
    return { status: "error", message: BOOKING_MESSAGES.profileUnavailable, fieldErrors: {} };
  }

  const supabase = await createClient();
  return createBooking({ supabase, user, now: new Date() }, raw);
}

/**
 * Cancelar una reserva propia desde «Mis reservas» (T09, C-01..C-04). Es un
 * endpoint público: comprueba sesión y rol en el servidor, valida el id con zod
 * y cancela solo vía `cancel_booking` (ver `cancelBooking`).
 *
 * Si cancela, revalida «Mis reservas» y redirige a ella con el aviso de éxito
 * (la reserva pasa a «Canceladas»). Si no, devuelve el mensaje de error.
 */
export async function cancelMyBooking(
  _previous: CancelBookingFormState,
  formData: FormData,
): Promise<CancelBookingFormState> {
  const raw = readFormFields(formData, ["bookingId"]);

  let user: CurrentUser | null;
  try {
    user = await getCurrentUser();
  } catch {
    return { status: "error", message: CANCEL_MESSAGES.profileUnavailable };
  }

  const supabase = await createClient();
  const result = await cancelBooking({ supabase, user, now: new Date() }, raw);
  if (result.status === "error") {
    return result;
  }

  revalidatePath(GUEST_HOME_PATH);
  // El anfitrión de la casa la ve ahora como «Cancelada por el inquilino».
  revalidatePath(HOST_HOME_PATH);
  redirect(cancelledNoticePath(result.bookingId));
}

/**
 * Cancelar una reserva de una casa propia desde el panel del anfitrión (T10,
 * C-01..C-04). Es un endpoint público: comprueba sesión y rol host en el
 * servidor (un inquilino recibe un rechazo claro), valida el id con zod,
 * comprueba que la reserva es de una de sus casas y cancela solo vía
 * `cancel_booking` (ver `cancelHostBooking`).
 *
 * Si cancela, revalida el panel y «Mis reservas» (el inquilino la verá como
 * «Cancelada por el anfitrión») y redirige al panel con el aviso de éxito.
 */
export async function cancelBookingAsHost(
  _previous: CancelBookingFormState,
  formData: FormData,
): Promise<CancelBookingFormState> {
  const raw = readFormFields(formData, ["bookingId", "houseFilter"]);

  let user: CurrentUser | null;
  try {
    user = await getCurrentUser();
  } catch {
    return { status: "error", message: HOST_CANCEL_MESSAGES.profileUnavailable };
  }

  const supabase = await createClient();
  const result = await cancelHostBooking({ supabase, user, now: new Date() }, raw);
  if (result.status === "error") {
    return result;
  }

  revalidatePath(HOST_HOME_PATH);
  revalidatePath(GUEST_HOME_PATH);
  redirect(hostCancelledNoticePath(result.bookingId, raw.houseFilter));
}
