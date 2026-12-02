import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import {
  bookingStatusText,
  stayPhase,
  type BookingViewer,
  type MyBooking,
  type StayPhase,
} from "@/lib/bookings/my-bookings";
import { formatCents, formatGuests, formatNights, formatStayDate } from "@/lib/bookings/price";
import { buildPhotoUrl } from "@/lib/catalog/houses";

type BookingItemProps = Readonly<{
  booking: MyBooking;
  /** Hoy en Europe/Madrid (AAAA-MM-DD). */
  today: string;
  /** Usuario de la sesión (para «Cancelada por ti»). */
  userId: string;
  /** URL base de Supabase (para la foto de la casa). */
  supabaseUrl: string;
  /** Acciones de la reserva (cancelar; en T12, valorar). */
  actions?: ReactNode;
  /**
   * Quién la mira (por defecto el inquilino). Para el anfitrión cambia la
   * etiqueta de las canceladas («Cancelada por el inquilino»).
   */
  viewer?: BookingViewer;
  /** Nombre del inquilino; solo en el panel del anfitrión. */
  guestName?: string;
  /** Nivel del título de la casa (3 en «Mis reservas», 4 en el panel del anfitrión). */
  headingLevel?: 3 | 4;
}>;

const BADGE_CLASSES: Readonly<Record<StayPhase, string>> = {
  upcoming: "bg-emerald-50 text-emerald-800",
  "in-progress": "bg-sky-50 text-sky-800",
  finished: "bg-stone-100 text-stone-700",
  cancelled: "bg-red-50 text-red-800",
};

/** Tarjeta de una reserva (del inquilino o de una casa del anfitrión). */
export function BookingItem({
  booking,
  today,
  userId,
  supabaseUrl,
  actions,
  viewer,
  guestName,
  headingLevel = 3,
}: BookingItemProps) {
  const badgeClass = BADGE_CLASSES[stayPhase(booking, today)];
  const Heading = headingLevel === 4 ? "h4" : "h3";

  return (
    <article className="flex flex-col gap-4 rounded-lg border border-stone-200 bg-white p-4 shadow-sm sm:flex-row">
      <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden rounded-md bg-stone-100 sm:w-40">
        {booking.mainPhotoPath === null ? (
          <div className="flex h-full w-full items-center justify-center text-sm text-stone-500">
            Sin foto
          </div>
        ) : (
          // Decorativa: el título de la casa va justo al lado. Las fotos ya
          // están optimizadas (webp) al subirlas.
          <Image
            src={buildPhotoUrl(supabaseUrl, booking.mainPhotoPath)}
            alt=""
            fill
            unoptimized
            sizes="(min-width: 640px) 160px, 100vw"
            className="object-cover"
          />
        )}
      </div>

      <div className="flex flex-1 flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <Heading className="text-lg font-semibold text-stone-900">
              <Link
                href={`/casas/${booking.houseId}`}
                className="hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
              >
                {booking.houseTitle}
              </Link>
            </Heading>
            <p className="text-sm text-stone-600">{booking.houseProvince}</p>
          </div>
          <p className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${badgeClass}`}>
            <span className="sr-only">Estado: </span>
            {bookingStatusText(booking, today, userId, viewer)}
          </p>
        </div>

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm text-stone-800 sm:grid-cols-[auto_1fr_auto_1fr]">
          {guestName === undefined ? null : (
            <>
              <dt className="font-medium">Reservada por</dt>
              <dd className="sm:col-span-3">{guestName}</dd>
            </>
          )}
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

        {actions === undefined ? null : <div className="mt-auto">{actions}</div>}
      </div>
    </article>
  );
}
