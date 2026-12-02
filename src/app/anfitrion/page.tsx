import type { Metadata } from "next";
import { Suspense } from "react";

import { PanelShell } from "@/components/auth/panel-shell";
import { HostBookings } from "@/components/host-panel/host-bookings";
import { HostHouses } from "@/components/host-panel/host-houses";
import { HOST_HOME_PATH } from "@/lib/auth/access";
import { buildPageTitle } from "@/lib/site";

export const metadata: Metadata = {
  title: buildPageTitle("Panel del anfitrión"),
  robots: { index: false },
};

type HostDashboardPageProps = Readonly<{
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}>;

/**
 * Panel del anfitrión (solo anfitriones, comprobado en el servidor por
 * PanelShell). Cada bloque es una `<section>` con su `<h2>`: «Tus casas»
 * (T11) y «Reservas de tus casas» (T10); T13 (estadísticas) añadirá la suya.
 */
export default function HostDashboardPage({ searchParams }: HostDashboardPageProps) {
  return (
    <PanelShell role="host" returnTo={HOST_HOME_PATH}>
      {(user) => (
        <div className="flex flex-col gap-10">
          <div className="flex flex-col gap-1">
            <h1 className="text-3xl font-bold tracking-tight text-emerald-800">
              Panel del anfitrión
            </h1>
            <p className="text-stone-700">Hola, {user.fullName}.</p>
          </div>

          <section aria-labelledby="host-houses-title" className="flex flex-col gap-6">
            <h2 id="host-houses-title" className="text-2xl font-semibold text-stone-900">
              Tus casas
            </h2>
            <Suspense
              fallback={
                <p role="status" className="text-stone-500">
                  Cargando tus casas…
                </p>
              }
            >
              <HostHouses userId={user.id} searchParams={searchParams} />
            </Suspense>
          </section>

          <section aria-labelledby="host-bookings-title" className="flex flex-col gap-6">
            <h2 id="host-bookings-title" className="text-2xl font-semibold text-stone-900">
              Reservas de tus casas
            </h2>
            <Suspense
              fallback={
                <p role="status" className="text-stone-500">
                  Cargando las reservas de tus casas…
                </p>
              }
            >
              <HostBookings userId={user.id} searchParams={searchParams} />
            </Suspense>
          </section>
        </div>
      )}
    </PanelShell>
  );
}
