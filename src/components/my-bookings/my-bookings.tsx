import Link from "next/link";
import type { ReactNode } from "react";

import { BookingItem } from "@/components/my-bookings/booking-item";
import { CancelBookingForm } from "@/components/my-bookings/cancel-booking-form";
import { CancelSuccess } from "@/components/my-bookings/cancel-success";
import { ReviewAction } from "@/components/my-bookings/review-action";
import { CANCELLED_PARAM, parseCancelledParam } from "@/lib/bookings/cancel";
import {
  canCancel,
  groupMyBookings,
  stayRangeLabel,
  type MyBooking,
} from "@/lib/bookings/my-bookings";
import { fetchMyBookings, type MyBookingsResult } from "@/lib/bookings/queries";
import { todayMadrid } from "@/lib/dates";
import { getSupabaseEnv } from "@/lib/env";
import { REVIEWED_PARAM, parseReviewedParam } from "@/lib/reviews/create";
import { reviewEligibility, type MyReview } from "@/lib/reviews/eligibility";
import { fetchMyReviews } from "@/lib/reviews/queries";
import { createClient } from "@/lib/supabase/server";

type SearchParams = Record<string, string | string[] | undefined>;

type MyBookingsProps = Readonly<{
  userId: string;
  searchParams: Promise<SearchParams>;
}>;

/**
 * Reservas del inquilino y sus valoraciones (dos consultas en paralelo, sin
 * N+1), leídas en el servidor con su sesión. Lee cookies y `searchParams`:
 * debe renderizarse dentro de un `<Suspense>` (cacheComponents).
 */
export async function MyBookings({ userId, searchParams }: MyBookingsProps) {
  const params = await searchParams;
  const supabase = await createClient();
  const [result, reviewsResult] = await Promise.all([
    fetchMyBookings(supabase, userId),
    fetchMyReviews(supabase, userId),
  ]);

  return (
    <MyBookingsView
      result={result}
      reviews={reviewsResult.status === "ok" ? reviewsResult.reviews : null}
      today={todayMadrid()}
      userId={userId}
      supabaseUrl={getSupabaseEnv().url}
      cancelledId={parseCancelledParam(params[CANCELLED_PARAM])}
      reviewedId={parseReviewedParam(params[REVIEWED_PARAM])}
    />
  );
}

type MyBookingsViewProps = Readonly<{
  result: MyBookingsResult;
  /**
   * Valoraciones del inquilino por reserva, o `null` si no se han podido leer
   * (entonces no se muestra ni «Valorar» ni «Tu valoración», sino un aviso).
   */
  reviews: ReadonlyMap<string, MyReview> | null;
  /** Hoy en Europe/Madrid (AAAA-MM-DD). */
  today: string;
  userId: string;
  supabaseUrl: string;
  /** Reserva recién cancelada (de la URL), o `null`. */
  cancelledId: string | null;
  /** Reserva recién valorada (de la URL), o `null`. */
  reviewedId: string | null;
}>;

/** Vista de «Mis reservas» (sin acceso a datos, para poder testearla). */
export function MyBookingsView({
  result,
  reviews,
  today,
  userId,
  supabaseUrl,
  cancelledId,
  reviewedId,
}: MyBookingsViewProps) {
  if (result.status === "error") {
    return (
      <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-4 text-red-800">
        No hemos podido cargar tus reservas. Recarga la página o inténtalo de nuevo en unos minutos.
      </p>
    );
  }

  if (result.bookings.length === 0) {
    return (
      <div className="flex flex-col gap-3 rounded-md border border-stone-200 bg-white p-6 text-stone-700">
        <p>Todavía no tienes reservas.</p>
        <Link
          href="/"
          className="self-start rounded-md bg-emerald-700 px-4 py-2 font-medium text-white hover:bg-emerald-800"
        >
          Buscar una casa
        </Link>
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
  // Igual con la valorada: debe ser suya y tener ya valoración.
  const justReviewed =
    reviewedId === null || reviews === null
      ? undefined
      : groups.past.find((booking) => booking.id === reviewedId && reviews.has(booking.id));

  // «Valorar» o «Tu valoración» (V-01, V-02); nada en las demás.
  const reviewAction = (booking: MyBooking): ReactNode => {
    if (reviews === null) {
      return undefined;
    }
    const review = reviews.get(booking.id);
    const eligibility = reviewEligibility(booking, review !== undefined, today);
    return eligibility === "eligible" || eligibility === "already-reviewed" ? (
      <ReviewAction booking={booking} review={review} today={today} />
    ) : undefined;
  };

  const item = (booking: MyBooking, actions?: ReactNode) => (
    <li key={booking.id}>
      <BookingItem
        booking={booking}
        today={today}
        userId={userId}
        supabaseUrl={supabaseUrl}
        actions={actions}
      />
    </li>
  );

  return (
    <div className="flex flex-col gap-8">
      {justReviewed === undefined ? null : (
        <CancelSuccess key={`reviewed-${justReviewed.id}`}>
          ¡Gracias! Hemos guardado tu valoración de {justReviewed.houseTitle}{" "}
          {stayRangeLabel(justReviewed.checkIn, justReviewed.checkOut)}. Ya aparece en{" "}
          <Link href={`/casas/${justReviewed.houseId}`} className="font-medium underline">
            la ficha de la casa
          </Link>
          .
        </CancelSuccess>
      )}

      {reviews === null && groups.past.length > 0 ? (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-4 text-red-800">
          No hemos podido comprobar tus valoraciones, así que ahora no puedes valorar tus
          estancias desde aquí. Recarga la página o inténtalo de nuevo en unos minutos.
        </p>
      ) : null}

      {justCancelled === undefined ? null : (
        <CancelSuccess key={justCancelled.id}>
          Has cancelado tu reserva en {justCancelled.houseTitle}{" "}
          {stayRangeLabel(justCancelled.checkIn, justCancelled.checkOut)}. Esas fechas vuelven a
          estar disponibles.
        </CancelSuccess>
      )}

      <BookingSection
        id="upcoming"
        title="Próximas"
        count={groups.upcoming.length}
        empty={
          <>
            No tienes reservas próximas.{" "}
            <Link href="/" className="font-medium text-emerald-800 underline">
              Busca una casa
            </Link>
            .
          </>
        }
      >
        {groups.upcoming.map((booking) =>
          item(
            booking,
            canCancel(booking, today) ? (
              <CancelBookingForm
                bookingId={booking.id}
                houseTitle={booking.houseTitle}
                stayLabel={stayRangeLabel(booking.checkIn, booking.checkOut)}
              />
            ) : undefined,
          ),
        )}
      </BookingSection>

      <BookingSection
        id="past"
        title="En curso y pasadas"
        count={groups.past.length}
        empty="No tienes estancias en curso ni pasadas."
      >
        {groups.past.map((booking) => item(booking, reviewAction(booking)))}
      </BookingSection>

      <BookingSection
        id="cancelled"
        title="Canceladas"
        count={groups.cancelled.length}
        empty="No tienes reservas canceladas."
      >
        {groups.cancelled.map((booking) => item(booking))}
      </BookingSection>
    </div>
  );
}

type BookingSectionProps = Readonly<{
  id: string;
  title: string;
  count: number;
  empty: ReactNode;
  children: ReactNode;
  /** Prefijo del id del encabezado (único en la página). */
  idPrefix?: string;
  /** Nivel del encabezado (2 en «Mis reservas», 3 en el panel del anfitrión). */
  headingLevel?: 2 | 3;
}>;

/** Sección de reservas (Próximas, En curso y pasadas, Canceladas). */
export function BookingSection({
  id,
  title,
  count,
  empty,
  children,
  idPrefix = "my-bookings",
  headingLevel = 2,
}: BookingSectionProps) {
  const headingId = `${idPrefix}-${id}`;
  const Heading = headingLevel === 3 ? "h3" : "h2";
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <Heading id={headingId} className="text-xl font-semibold text-stone-900">
        {title} <span className="text-base font-normal text-stone-500">({count})</span>
      </Heading>
      {count === 0 ? (
        <p className="text-stone-600">{empty}</p>
      ) : (
        <ul className="flex flex-col gap-4">{children}</ul>
      )}
    </section>
  );
}
