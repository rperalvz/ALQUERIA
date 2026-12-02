import type { SupabaseClient } from "@supabase/supabase-js";

import {
  HOST_BOOKINGS_SELECT,
  HOST_HOUSES_SELECT,
  parseHostBookingRows,
  parseHostHouseRows,
  withGuestNames,
  type HostBooking,
  type HostBookingRow,
  type HostHouse,
  type HouseFilter,
} from "@/lib/bookings/host-bookings";
import { MY_BOOKINGS_SELECT, parseMyBookingRows, type MyBooking } from "@/lib/bookings/my-bookings";
import { fetchDisplayNames } from "@/lib/houses/queries";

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

export type HostBookingsResult =
  | Readonly<{ status: "error" }>
  /** El anfitrión aún no tiene casas. */
  | Readonly<{ status: "no-houses" }>
  /** `?casa=` no es un id válido o no es una de sus casas: no se muestra nada. */
  | Readonly<{ status: "unknown-house"; houses: HostHouse[] }>
  | Readonly<{
      status: "ok";
      houses: HostHouse[];
      /** Casa filtrada, o `null` si se muestran todas. */
      selectedHouseId: string | null;
      bookings: HostBooking[];
    }>;

/**
 * Reservas de las casas del anfitrión `hostId` (T10), leídas con su sesión.
 *
 * 1. Sus casas (`houses.host_id = hostId`).
 * 2. Las reservas de esas casas (`house_id in (...)`), además de por RLS (que
 *    también deja ver a un usuario sus propias reservas como inquilino). Un
 *    `?casa=` ajeno o inválido no consulta nada.
 * 3. Los nombres de los inquilinos de `profile_names` (P-01). Son decorativos:
 *    si fallan, se muestra «Inquilino» y la lista sigue saliendo.
 *
 * Un fallo de las consultas 1 o 2, o una fila malformada, es `error`: nunca
 * se devuelve una lista vacía engañosa (D-07).
 */
export async function fetchHostBookings(
  supabase: SupabaseClient,
  hostId: string,
  filter: HouseFilter,
): Promise<HostBookingsResult> {
  const housesResponse = await supabase
    .from("houses")
    .select(HOST_HOUSES_SELECT)
    .eq("host_id", hostId)
    .order("title", { ascending: true });
  if (housesResponse.error) {
    return { status: "error" };
  }
  const houses = parseHostHouseRows(housesResponse.data);
  if (houses === null) {
    return { status: "error" };
  }
  if (houses.length === 0) {
    return { status: "no-houses" };
  }

  let houseIds: string[];
  if (filter.kind === "all") {
    houseIds = houses.map((house) => house.id);
  } else if (filter.kind === "house" && houses.some((house) => house.id === filter.houseId)) {
    houseIds = [filter.houseId];
  } else {
    return { status: "unknown-house", houses };
  }

  const { data, error } = await supabase
    .from("bookings")
    .select(HOST_BOOKINGS_SELECT)
    .in("house_id", houseIds)
    .order("check_in", { ascending: true });
  if (error) {
    return { status: "error" };
  }
  const rows = parseHostBookingRows(data, new Set(houseIds));
  if (rows === null) {
    return { status: "error" };
  }

  return {
    status: "ok",
    houses,
    selectedHouseId: filter.kind === "house" ? filter.houseId : null,
    bookings: withGuestNames(rows, await fetchGuestNames(supabase, rows)),
  };
}

/** Nombres de los inquilinos, o `null` si no se pueden leer (nunca lanza). */
async function fetchGuestNames(
  supabase: SupabaseClient,
  rows: readonly HostBookingRow[],
): Promise<Map<string, string> | null> {
  try {
    return await fetchDisplayNames(
      supabase,
      rows.map((row) => row.guestId),
    );
  } catch {
    return null;
  }
}
