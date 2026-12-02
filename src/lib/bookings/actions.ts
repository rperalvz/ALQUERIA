"use server";

import { getCurrentUser, type CurrentUser } from "@/lib/auth/current-user";
import { readFormFields } from "@/lib/auth/schemas";
import { createBooking } from "@/lib/bookings/create";
import { BOOKING_MESSAGES } from "@/lib/bookings/errors";
import type { BookingFormState } from "@/lib/bookings/form-state";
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
