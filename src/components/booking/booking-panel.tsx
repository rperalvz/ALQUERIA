import type { ReactNode } from "react";

import { BookingForm } from "@/components/booking/booking-form";
import { BookingNotice } from "@/components/booking/booking-notice";
import { getCurrentUser, type CurrentUser } from "@/lib/auth/current-user";
import { decideBookingAccess } from "@/lib/bookings/access";
import { todayMadrid } from "@/lib/dates";
import type { HouseDetail } from "@/lib/houses/detail";

export type BookableHouse = Pick<HouseDetail, "id" | "hostId" | "maxGuests" | "pricePerNight">;

type SessionResult =
  | Readonly<{ status: "ok"; user: CurrentUser | null }>
  | Readonly<{ status: "error" }>;

async function loadSession(): Promise<SessionResult> {
  try {
    return { status: "ok", user: await getCurrentUser() };
  } catch {
    return { status: "error" };
  }
}

function BookingSection({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <section
      aria-labelledby="booking-title"
      className="flex flex-col gap-4 rounded-lg border border-stone-200 bg-white p-4"
    >
      <h2 id="booking-title" className="text-xl font-semibold text-stone-900">
        Reservar
      </h2>
      {children}
    </section>
  );
}

/**
 * Bloque de reserva de la ficha. Depende de la sesión (lee cookies), así que se
 * renderiza en su propio `<Suspense>`: el resto de la ficha no lo espera. Qué
 * se muestra lo decide el servidor con el rol de `public.profiles`.
 */
export async function BookingPanel({ house }: Readonly<{ house: BookableHouse }>) {
  const session = await loadSession();
  if (session.status === "error") {
    return (
      <BookingSection>
        <p role="alert" className="text-red-700">
          No se pudo comprobar tu sesión. Recarga la página para reservar.
        </p>
      </BookingSection>
    );
  }

  const access = decideBookingAccess(session.user, house.hostId);
  return (
    <BookingSection>
      {access === "allowed" ? (
        <BookingForm
          houseId={house.id}
          pricePerNight={house.pricePerNight}
          maxGuests={house.maxGuests}
          today={todayMadrid()}
        />
      ) : (
        <BookingNotice access={access} houseId={house.id} />
      )}
    </BookingSection>
  );
}

/** Marcador mientras se comprueba la sesión. */
export function BookingPanelFallback() {
  return (
    <BookingSection>
      <p role="status" className="text-stone-500">
        Cargando el formulario de reserva…
      </p>
    </BookingSection>
  );
}
