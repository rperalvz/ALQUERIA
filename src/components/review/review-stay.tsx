import Link from "next/link";
import type { ReactNode } from "react";

import { ReviewForm } from "@/components/review/review-form";
import { MyReviewSummary } from "@/components/review/my-review-summary";
import { GUEST_HOME_PATH } from "@/lib/auth/access";
import { formatNights, formatStayDate } from "@/lib/bookings/price";
import type { MyBooking } from "@/lib/bookings/my-bookings";
import { todayMadrid } from "@/lib/dates";
import { reviewEligibility } from "@/lib/reviews/eligibility";
import { fetchReviewTarget, type ReviewTargetResult } from "@/lib/reviews/queries";
import { createClient } from "@/lib/supabase/server";

type ReviewStayProps = Readonly<{
  userId: string;
  params: Promise<{ id: string }>;
}>;

/**
 * Contenido de «Valorar estancia», leído en el servidor con la sesión del
 * inquilino. Lee `params` y cookies: debe renderizarse dentro de un
 * `<Suspense>` (cacheComponents).
 */
export async function ReviewStay({ userId, params }: ReviewStayProps) {
  const { id } = await params;
  const supabase = await createClient();
  const result = await fetchReviewTarget(supabase, userId, id);
  return <ReviewStayView result={result} today={todayMadrid()} />;
}

type ReviewStayViewProps = Readonly<{
  result: ReviewTargetResult;
  /** Hoy en Europe/Madrid (AAAA-MM-DD). */
  today: string;
}>;

/**
 * Vista de «Valorar estancia» (sin acceso a datos, para poder testearla). Solo
 * muestra el formulario si la reserva se puede valorar (V-01, V-02); en
 * cualquier otro caso, un aviso con enlace de vuelta a «Mis reservas».
 */
export function ReviewStayView({ result, today }: ReviewStayViewProps) {
  if (result.status === "error") {
    return (
      <Notice tone="error">
        No hemos podido cargar la reserva. Recarga la página o inténtalo de nuevo en unos minutos.
      </Notice>
    );
  }
  if (result.status === "not_found") {
    return (
      <Notice tone="info">
        No hemos encontrado esa reserva entre las tuyas. Comprueba el enlace o elige la estancia
        desde «Mis reservas».
      </Notice>
    );
  }

  const { booking, review } = result;
  const eligibility = reviewEligibility(booking, review !== null, today);

  return (
    <div className="flex flex-col gap-6">
      <StaySummary booking={booking} />

      {eligibility === "eligible" ? (
        <ReviewForm bookingId={booking.id} />
      ) : eligibility === "already-reviewed" && review !== null ? (
        <Notice tone="info">
          <span className="flex flex-col gap-2">
            <span>
              Ya has valorado esta estancia. Las valoraciones son definitivas y no se pueden
              modificar.
            </span>
            <MyReviewSummary review={review} />
          </span>
        </Notice>
      ) : eligibility === "cancelled" ? (
        <Notice tone="info">
          Esta reserva está cancelada, así que no se puede valorar. Solo se valoran las estancias
          confirmadas que ya han terminado.
        </Notice>
      ) : (
        <Notice tone="info">
          Esta estancia todavía no ha terminado. Podrás valorarla a partir del{" "}
          {formatStayDate(booking.checkOut)}, el día de salida.
        </Notice>
      )}
    </div>
  );
}

/** Casa y fechas de la estancia que se valora. */
function StaySummary({ booking }: Readonly<{ booking: MyBooking }>) {
  return (
    <section
      aria-labelledby="review-stay-house"
      className="flex flex-col gap-2 rounded-lg border border-stone-200 bg-white p-4 shadow-sm"
    >
      <h2 id="review-stay-house" className="text-lg font-semibold text-stone-900">
        <Link
          href={`/casas/${booking.houseId}`}
          className="hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
        >
          {booking.houseTitle}
        </Link>
      </h2>
      <p className="text-sm text-stone-600">{booking.houseProvince}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm text-stone-800">
        <dt className="font-medium">Entrada</dt>
        <dd>{formatStayDate(booking.checkIn)}</dd>
        <dt className="font-medium">Salida</dt>
        <dd>{formatStayDate(booking.checkOut)}</dd>
        <dt className="font-medium">Estancia</dt>
        <dd>{formatNights(booking.nights)}</dd>
      </dl>
    </section>
  );
}

/** Aviso con enlace de vuelta a «Mis reservas». */
function Notice({ tone, children }: Readonly<{ tone: "info" | "error"; children: ReactNode }>) {
  const classes =
    tone === "error"
      ? "border-red-200 bg-red-50 text-red-800"
      : "border-stone-200 bg-white text-stone-800";
  return (
    <div className={`flex flex-col gap-3 rounded-md border p-4 ${classes}`}>
      <p role={tone === "error" ? "alert" : "status"}>{children}</p>
      <Link
        href={GUEST_HOME_PATH}
        className="self-start font-medium text-emerald-800 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
      >
        Volver a «Mis reservas»
      </Link>
    </div>
  );
}
