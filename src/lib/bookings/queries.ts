import type { SupabaseClient } from "@supabase/supabase-js";

import { MY_BOOKINGS_SELECT, parseMyBookingRows, type MyBooking } from "@/lib/bookings/my-bookings";

export type MyBookingsResult =
  | Readonly<{ status: "ok"; bookings: MyBooking[] }>
  | Readonly<{ status: "error" }>;

/**
 * Reservas del inquilino `guestId`, leídas con su sesión. Se filtra por
 * `guest_id` además de por RLS (que también deja ver al anfitrión las reservas
 * de sus casas). Un fallo de la consulta o una fila malformada es `error`:
 * nunca se devuelve una lista vacía engañosa (D-07).
 */
export async function fetchMyBookings(
  supabase: SupabaseClient,
  guestId: string,
): Promise<MyBookingsResult> {
  const { data, error } = await supabase
    .from("bookings")
    .select(MY_BOOKINGS_SELECT)
    .eq("guest_id", guestId)
    .order("check_in", { ascending: true });

  if (error) {
    return { status: "error" };
  }
  const bookings = parseMyBookingRows(data);
  return bookings === null ? { status: "error" } : { status: "ok", bookings };
}
