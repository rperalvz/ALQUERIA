import Link from "next/link";

import { GUEST_HOME_PATH } from "@/lib/auth/access";
import type { ConfirmedBooking } from "@/lib/bookings/form-state";
import { formatCents, formatGuests, formatNights, formatStayDate } from "@/lib/bookings/price";

type BookingConfirmationProps = Readonly<{
  booking: ConfirmedBooking;
}>;

/** Resumen de una reserva recién creada, con el total que ha fijado el servidor. */
export function BookingConfirmation({ booking }: BookingConfirmationProps) {
  return (
    <div
      role="status"
      className="flex flex-col gap-3 rounded-md border border-emerald-200 bg-emerald-50 p-4 text-stone-800"
    >
      <p className="text-lg font-semibold text-emerald-900">¡Reserva confirmada!</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="font-medium">Entrada</dt>
        <dd>{formatStayDate(booking.checkIn)}</dd>
        <dt className="font-medium">Salida</dt>
        <dd>{formatStayDate(booking.checkOut)}</dd>
        <dt className="font-medium">Estancia</dt>
        <dd>{formatNights(booking.nights)}</dd>
        <dt className="font-medium">Huéspedes</dt>
        <dd>{formatGuests(booking.guests)}</dd>
        <dt className="font-medium">Total</dt>
        <dd className="font-semibold">{formatCents(booking.totalCents)}</dd>
      </dl>
      <Link
        href={GUEST_HOME_PATH}
        className="self-start rounded-md bg-emerald-700 px-4 py-2 font-medium text-white hover:bg-emerald-800"
      >
        Ver mis reservas
      </Link>
    </div>
  );
}
