import { z } from "zod";

import {
  MY_BOOKINGS_SELECT,
  myBookingRowSchema,
  toMyBooking,
  type MyBooking,
} from "@/lib/bookings/my-bookings";

/**
 * Panel del anfitrión (T10): reservas de sus casas. Funciones puras; la
 * lectura está en `queries.ts` (`fetchHostBookings`).
 */

/** Casas del anfitrión: solo lo necesario para el filtro por casa. */
export const HOST_HOUSES_SELECT = "id, title";

/**
 * Las mismas columnas que «Mis reservas» más el inquilino (`guest_id`). El
 * nombre del inquilino NO se lee de `profiles` (P-01): sale de la vista
 * `profile_names`, que solo se lo muestra al anfitrión de la casa.
 */
export const HOST_BOOKINGS_SELECT = `guest_id, ${MY_BOOKINGS_SELECT}`;

/** Nombre que se muestra si no se puede leer el del inquilino. */
export const UNKNOWN_GUEST_NAME = "Inquilino";

/** Parámetro de la URL con el filtro por casa (`/anfitrion?casa=<id>`). */
export const HOUSE_FILTER_PARAM = "casa";

export type HostHouse = Readonly<{ id: string; title: string }>;

/** Reserva de una casa del anfitrión, con su inquilino. */
export type HostBookingRow = MyBooking & Readonly<{ guestId: string }>;

/** Reserva lista para mostrar en el panel, con el nombre del inquilino. */
export type HostBooking = HostBookingRow & Readonly<{ guestName: string }>;

const hostHouseRowsSchema = z.array(z.object({ id: z.string().min(1), title: z.string() }));

/**
 * Casas del anfitrión a partir de las filas de `houses`.
 * @returns `null` si el formato no es el esperado.
 */
export function parseHostHouseRows(rows: unknown): HostHouse[] | null {
  const parsed = hostHouseRowsSchema.safeParse(rows);
  return parsed.success ? parsed.data.map((row) => ({ id: row.id, title: row.title })) : null;
}

const hostBookingRowSchema = myBookingRowSchema.extend({ guest_id: z.string().min(1) });

/**
 * Convierte las filas de `bookings` en reservas del anfitrión.
 * @param houseIds Casas por las que se ha filtrado la consulta.
 * @returns `null` si alguna fila está malformada o es de una casa que no está
 * en `houseIds` (defensa en profundidad: nunca se muestra una reserva ajena).
 */
export function parseHostBookingRows(
  rows: unknown,
  houseIds: ReadonlySet<string>,
): HostBookingRow[] | null {
  const parsed = z.array(hostBookingRowSchema).safeParse(rows);
  if (!parsed.success) {
    return null;
  }
  const bookings: HostBookingRow[] = [];
  for (const row of parsed.data) {
    const booking = toMyBooking(row);
    if (booking === null || !houseIds.has(row.house_id)) {
      return null;
    }
    bookings.push({ ...booking, guestId: row.guest_id });
  }
  return bookings;
}

/**
 * Añade el nombre del inquilino a cada reserva. Los nombres son decorativos:
 * si no se pudieron leer (`null`) o falta alguno, se muestra «Inquilino».
 */
export function withGuestNames(
  bookings: readonly HostBookingRow[],
  names: ReadonlyMap<string, string> | null,
): HostBooking[] {
  return bookings.map((booking) => {
    const name = names?.get(booking.guestId)?.trim();
    return { ...booking, guestName: name === undefined || name === "" ? UNKNOWN_GUEST_NAME : name };
  });
}

/**
 * Filtro por casa leído de la URL:
 *   - "all": sin filtro (parámetro ausente o vacío).
 *   - "house": un UUID; la consulta comprueba además que la casa es suya.
 *   - "invalid": cualquier otra cosa (no se muestra ninguna reserva).
 */
export type HouseFilter =
  | Readonly<{ kind: "all" }>
  | Readonly<{ kind: "house"; houseId: string }>
  | Readonly<{ kind: "invalid" }>;

const houseIdSchema = z.guid();

export function parseHouseFilter(value: string | string[] | undefined): HouseFilter {
  if (value === undefined || value === "") {
    return { kind: "all" };
  }
  const parsed = houseIdSchema.safeParse(value);
  return parsed.success ? { kind: "house", houseId: parsed.data } : { kind: "invalid" };
}
