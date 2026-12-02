import type { BookingField } from "@/lib/bookings/errors";

/** Reserva recién creada, con los datos que ha guardado la base de datos. */
export type ConfirmedBooking = Readonly<{
  id: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  nights: number;
  /** Total calculado por la base de datos (R-04), en céntimos. */
  totalCents: number;
}>;

/**
 * Estado que devuelve la Server Action de reserva a `useActionState`. No
 * devuelve lo escrito: los campos del formulario son controlados y conservan
 * su valor cuando hay errores.
 */
export type BookingFormState =
  | Readonly<{ status: "idle" }>
  | Readonly<{
      status: "error";
      message: string;
      fieldErrors: Readonly<Partial<Record<BookingField, string>>>;
    }>
  | Readonly<{ status: "success"; booking: ConfirmedBooking }>;

export const INITIAL_BOOKING_STATE: BookingFormState = { status: "idle" };

export const BOOKING_FIELDS: readonly BookingField[] = ["checkIn", "checkOut", "guests"];
