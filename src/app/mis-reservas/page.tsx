import type { Metadata } from "next";
import { Suspense } from "react";

import { PanelShell } from "@/components/auth/panel-shell";
import { MyBookings } from "@/components/my-bookings/my-bookings";
import { GUEST_HOME_PATH } from "@/lib/auth/access";
import { buildPageTitle } from "@/lib/site";

export const metadata: Metadata = {
  title: buildPageTitle("Mis reservas"),
  robots: { index: false },
};

type MyBookingsPageProps = Readonly<{
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}>;

/** «Mis reservas» (solo inquilinos, comprobado en el servidor por PanelShell). */
export default function MyBookingsPage({ searchParams }: MyBookingsPageProps) {
  return (
    <PanelShell role="guest" returnTo={GUEST_HOME_PATH}>
      {(user) => (
        <section aria-labelledby="my-bookings-title" className="flex flex-col gap-6">
          <div className="flex flex-col gap-1">
            <h1 id="my-bookings-title" className="text-3xl font-bold tracking-tight text-emerald-800">
              Mis reservas
            </h1>
            <p className="text-stone-700">Hola, {user.fullName}.</p>
          </div>
          <Suspense
            fallback={
              <p role="status" className="text-stone-500">
                Cargando tus reservas…
              </p>
            }
          >
            <MyBookings userId={user.id} searchParams={searchParams} />
          </Suspense>
        </section>
      )}
    </PanelShell>
  );
}
