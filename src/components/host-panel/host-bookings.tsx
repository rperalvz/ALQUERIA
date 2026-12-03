import Link from "next/link";
import type { ReactNode } from "react";

import { BookingItem } from "@/components/my-bookings/booking-item";
import { CancelBookingForm } from "@/components/my-bookings/cancel-booking-form";
import { SuccessNotice } from "@/components/ui/success-notice";
import { BookingSection } from "@/components/my-bookings/my-bookings";
import { HOST_HOME_PATH } from "@/lib/auth/access";
import { CANCELLED_PARAM, parseCancelledParam } from "@/lib/bookings/cancel";
import {
  HOUSE_FILTER_PARAM,
  parseHouseFilter,
  type HostBooking,
  type HostHouse,
} from "@/lib/bookings/host-bookings";
import { canCancel, groupMyBookings, stayRangeLabel } from "@/lib/bookings/my-bookings";
import { fetchHostBookings, type HostBookingsResult } from "@/lib/bookings/queries";
import { todayMadrid } from "@/lib/dates";
import { NEW_HOUSE_PATH } from "@/lib/houses/publish";
import { getSupabaseEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

type SearchParams = Record<string, string | string[] | undefined>;

type HostBookingsProps = Readonly<{
  userId: string;
  searchParams: Promise<SearchParams>;
}>;

/**
 * Reservas de las casas del anfitrión, leídas en el servidor con su sesión.
 * Lee cookies y `searchParams`: debe renderizarse dentro de un `<Suspense>`
 * (cacheComponents).
 */
export async function HostBookings({ userId, searchParams }: HostBookingsProps) {
  const params = await searchParams;
  const supabase = await createClient();
  const result = await fetchHostBookings(
    supabase,
    userId,
    parseHouseFilter(params[HOUSE_FILTER_PARAM]),
  );

  return (
    <HostBookingsView
      result={result}
      today={todayMadrid()}
      userId={userId}
      supabaseUrl={getSupabaseEnv().url}
      cancelledId={parseCancelledParam(params[CANCELLED_PARAM])}
    />
  );
}

type HostBookingsViewProps = Readonly<{
  result: HostBookingsResult;
  /** Hoy en Europe/Madrid (AAAA-MM-DD). */
  today: string;
  /** Anfitrión de la sesión (para «Cancelada por ti»). */
  userId: string;
  supabaseUrl: string;
  /** Reserva recién cancelada (de la URL), o `null`. */
  cancelledId: string | null;
}>;

/** Prefijo de los ids de los encabezados (distinto del de «Mis reservas»). */
const ID_PREFIX = "host-bookings";

/** Vista de las reservas del anfitrión (sin acceso a datos, para poder testearla). */
export function HostBookingsView({
  result,
  today,
  userId,
  supabaseUrl,
  cancelledId,
}: HostBookingsViewProps) {
  if (result.status === "error") {
    return (
      <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-4 text-red-800">
        No hemos podido cargar las reservas de tus casas. Recarga la página o inténtalo de nuevo en
        unos minutos.
      </p>
    );
  }

  if (result.status === "no-houses") {
    return (
      <p className="rounded-md border border-stone-200 bg-white p-6 text-stone-700">
        Aún no has publicado casas. Cuando publiques una, aquí verás sus reservas.{" "}
        <Link href={NEW_HOUSE_PATH} className="font-medium text-emerald-800 underline">
          Publicar una casa
        </Link>
        .
      </p>
    );
  }

  if (result.status === "unknown-house") {
    return (
      <div className="flex flex-col gap-4">
        <HouseFilterForm houses={result.houses} selectedHouseId={null} />
        <p role="alert" className="rounded-md border border-amber-200 bg-amber-50 p-4 text-amber-900">
          Esa casa no está entre las tuyas.{" "}
          <Link href={HOST_HOME_PATH} className="font-medium underline">
            Ver las reservas de todas tus casas
          </Link>
          .
        </p>
      </div>
    );
  }

  const groups = groupMyBookings(result.bookings, today);
  // Solo se avisa si la reserva de la URL es de verdad una cancelada por él.
  const justCancelled =
    cancelledId === null
      ? undefined
      : groups.cancelled.find(
          (booking) => booking.id === cancelledId && booking.cancelledBy === userId,
        );
  const filtered = result.selectedHouseId !== null;

  const item = (booking: HostBooking, actions?: ReactNode) => (
    <li key={booking.id}>
      <BookingItem
        booking={booking}
        today={today}
        userId={userId}
        supabaseUrl={supabaseUrl}
        actions={actions}
        viewer={{ role: "host", guestId: booking.guestId }}
        guestName={booking.guestName}
        headingLevel={4}
      />
    </li>
  );

  return (
    <div className="flex flex-col gap-8">
      {justCancelled === undefined ? null : (
        <SuccessNotice key={justCancelled.id}>
          Has cancelado la reserva de {justCancelled.guestName} en {justCancelled.houseTitle}{" "}
          {stayRangeLabel(justCancelled.checkIn, justCancelled.checkOut)}. Esas fechas vuelven a
          estar disponibles.
        </SuccessNotice>
      )}

      {result.houses.length > 1 ? (
        <HouseFilterForm houses={result.houses} selectedHouseId={result.selectedHouseId} />
      ) : null}

      {result.bookings.length === 0 ? (
        <p className="rounded-md border border-stone-200 bg-white p-6 text-stone-700">
          {filtered ? "Esta casa aún no tiene reservas." : "Tus casas aún no tienen reservas."}
        </p>
      ) : (
        <>
          <BookingSection
            id="upcoming"
            idPrefix={ID_PREFIX}
            headingLevel={3}
            title="Próximas"
            count={groups.upcoming.length}
            empty="No hay reservas próximas."
          >
            {groups.upcoming.map((booking) =>
              item(
                booking,
                canCancel(booking, today) ? (
                  <CancelBookingForm
                    audience="host"
                    bookingId={booking.id}
                    houseTitle={booking.houseTitle}
                    guestName={booking.guestName}
                    houseFilter={result.selectedHouseId ?? undefined}
                    stayLabel={stayRangeLabel(booking.checkIn, booking.checkOut)}
                  />
                ) : undefined,
              ),
            )}
          </BookingSection>

          <BookingSection
            id="past"
            idPrefix={ID_PREFIX}
            headingLevel={3}
            title="En curso y pasadas"
            count={groups.past.length}
            empty="No hay estancias en curso ni pasadas."
          >
            {groups.past.map((booking) => item(booking))}
          </BookingSection>

          <BookingSection
            id="cancelled"
            idPrefix={ID_PREFIX}
            headingLevel={3}
            title="Canceladas"
            count={groups.cancelled.length}
            empty="No hay reservas canceladas."
          >
            {groups.cancelled.map((booking) => item(booking))}
          </BookingSection>
        </>
      )}
    </div>
  );
}

type HouseFilterFormProps = Readonly<{
  houses: readonly HostHouse[];
  selectedHouseId: string | null;
}>;

/**
 * Filtro por casa en la URL (`?casa=<id>`). Formulario GET: funciona sin
 * JavaScript. El servidor valida el id y comprueba que la casa es suya.
 */
function HouseFilterForm({ houses, selectedHouseId }: HouseFilterFormProps) {
  return (
    <form
      method="get"
      action={HOST_HOME_PATH}
      className="flex flex-wrap items-end gap-3 rounded-md border border-stone-200 bg-white p-4"
    >
      <div className="flex flex-col gap-1">
        <label htmlFor="host-bookings-house" className="text-sm font-medium text-stone-800">
          Casa
        </label>
        <select
          id="host-bookings-house"
          name={HOUSE_FILTER_PARAM}
          defaultValue={selectedHouseId ?? ""}
          className="rounded-md border border-stone-300 bg-white px-3 py-2 text-stone-900"
        >
          <option value="">Todas mis casas</option>
          {houses.map((house) => (
            <option key={house.id} value={house.id}>
              {house.title}
            </option>
          ))}
        </select>
      </div>
      <button
        type="submit"
        className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800"
      >
        Ver reservas
      </button>
    </form>
  );
}
