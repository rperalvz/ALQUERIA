import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { INVALID_FORM_MESSAGE, firstFieldErrors } from "@/lib/auth/form-state";
import { decideBookingAccess, type BookingUser } from "@/lib/bookings/access";
import {
  BOOKING_MESSAGES,
  bookingErrorMessage,
  type BookingField,
} from "@/lib/bookings/errors";
import {
  BOOKING_FIELDS,
  type BookingFormState,
  type ConfirmedBooking,
} from "@/lib/bookings/form-state";
import { countNights, toCents } from "@/lib/bookings/price";
import { buildBookingSchema, houseIdSchema } from "@/lib/bookings/schema";
import { todayMadrid } from "@/lib/dates";

/**
 * Lógica de la Server Action de reserva, separada de Next.js para poder
 * testearla con un cliente de Supabase simulado.
 *
 * Orden: casa válida → sesión y rol (R-06) → casa existente y no propia (R-05)
 * → fechas y huéspedes con zod (R-02, R-03) → INSERT. El INSERT nunca envía
 * `total_price` (R-04, lo fija el trigger), ni `guest_id` (default
 * `auth.uid()`) ni `status` (default `confirmed`). La base de datos vuelve a
 * garantizar todas las reglas; sus errores se traducen con
 * `bookingErrorMessage`.
 */

export type CreateBookingDeps = Readonly<{
  supabase: SupabaseClient;
  /** Usuario de la petición (rol leído de `public.profiles`), o `null`. */
  user: BookingUser | null;
  /** Instante actual; "hoy" se calcula en Europe/Madrid a partir de él. */
  now: Date;
}>;

/** Datos del formulario tal y como llegan (sin validar). */
export type RawBookingForm = Readonly<Partial<Record<"houseId" | BookingField, unknown>>>;

const HOUSE_SELECT = "id, host_id, max_guests";
const BOOKING_SELECT = "id, check_in, check_out, guests, total_price";

const houseRowSchema = z.object({
  id: z.string().min(1),
  host_id: z.string().min(1),
  max_guests: z.number().int().min(1),
});

const bookingRowSchema = z.object({
  id: z.string().min(1),
  check_in: z.string(),
  check_out: z.string(),
  guests: z.number().int(),
  total_price: z.coerce.number().positive(),
});

function errorState(
  message: string,
  fieldErrors: Partial<Record<BookingField, string>> = {},
): BookingFormState {
  return { status: "error", message, fieldErrors };
}

/** Convierte la fila creada en el resumen de la confirmación. */
export function parseCreatedBooking(row: unknown): ConfirmedBooking | null {
  const parsed = bookingRowSchema.safeParse(row);
  if (!parsed.success) {
    return null;
  }
  const { id, check_in, check_out, guests, total_price } = parsed.data;
  const nights = countNights(check_in, check_out);
  if (nights === null) {
    return null;
  }
  return {
    id,
    checkIn: check_in,
    checkOut: check_out,
    guests,
    nights,
    totalCents: toCents(total_price),
  };
}

export async function createBooking(
  { supabase, user, now }: CreateBookingDeps,
  raw: RawBookingForm,
): Promise<BookingFormState> {
  const houseId = houseIdSchema.safeParse(raw.houseId);
  if (!houseId.success) {
    return errorState(BOOKING_MESSAGES.houseNotFound);
  }

  // R-06 (comprobación previa con mensaje claro; RLS lo vuelve a exigir).
  if (user === null) {
    return errorState(BOOKING_MESSAGES.signInRequired);
  }
  if (user.role !== "guest") {
    return errorState(BOOKING_MESSAGES.hostCannotBook);
  }

  // max_guests y host_id se leen de la base de datos, nunca del cliente.
  const { data: houseData, error: houseError } = await supabase
    .from("houses")
    .select(HOUSE_SELECT)
    .eq("id", houseId.data)
    .maybeSingle();
  if (houseError) {
    return errorState(BOOKING_MESSAGES.houseLoadFailed);
  }
  if (houseData === null) {
    return errorState(BOOKING_MESSAGES.houseNotFound);
  }
  const house = houseRowSchema.safeParse(houseData);
  if (!house.success) {
    return errorState(BOOKING_MESSAGES.houseLoadFailed);
  }

  // R-05
  if (decideBookingAccess(user, house.data.host_id) === "own-house") {
    return errorState(BOOKING_MESSAGES.ownHouse);
  }

  // R-02 y R-03
  const schema = buildBookingSchema({ today: todayMadrid(now), maxGuests: house.data.max_guests });
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return errorState(INVALID_FORM_MESSAGE, firstFieldErrors(parsed.error, BOOKING_FIELDS));
  }

  const { data, error } = await supabase
    .from("bookings")
    .insert({
      house_id: house.data.id,
      check_in: parsed.data.checkIn,
      check_out: parsed.data.checkOut,
      guests: parsed.data.guests,
    })
    .select(BOOKING_SELECT)
    .single();

  if (error) {
    const translated = bookingErrorMessage(error);
    return translated.field === undefined
      ? errorState(translated.message)
      : errorState(INVALID_FORM_MESSAGE, { [translated.field]: translated.message });
  }

  const booking = parseCreatedBooking(data);
  if (booking === null) {
    // La reserva existe (el INSERT no ha fallado): no se invita a repetirla.
    return errorState(BOOKING_MESSAGES.createdWithoutSummary);
  }
  return { status: "success", booking };
}
