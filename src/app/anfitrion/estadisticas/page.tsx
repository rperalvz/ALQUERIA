import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { PanelShell } from "@/components/auth/panel-shell";
import { HostStats } from "@/components/host-stats/host-stats";
import { HOST_HOME_PATH } from "@/lib/auth/access";
import { HOST_STATS_PATH } from "@/lib/stats/params";
import { buildPageTitle } from "@/lib/site";

export const metadata: Metadata = {
  title: buildPageTitle("Estadísticas de tus casas"),
  robots: { index: false },
};

type HostStatsPageProps = Readonly<{
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}>;

/**
 * Estadísticas del anfitrión (T13, SPEC §6). Solo anfitriones, comprobado en
 * el servidor por PanelShell. El mes se elige con `?mes=AAAA-MM` (por defecto,
 * el actual en Europe/Madrid).
 */
export default function HostStatsPage({ searchParams }: HostStatsPageProps) {
  return (
    <PanelShell role="host" returnTo={HOST_STATS_PATH}>
      {(user) => (
        <div className="flex flex-col gap-8">
          <div className="flex flex-col gap-1">
            <Link href={HOST_HOME_PATH} className="text-sm font-medium text-emerald-800 underline">
              Volver al panel
            </Link>
            <h1 className="text-3xl font-bold tracking-tight text-emerald-800">
              Estadísticas de tus casas
            </h1>
            <p className="text-stone-700">
              Reservas, ocupación, ingresos y cancelaciones del mes que elijas.
            </p>
          </div>

          <Suspense
            fallback={
              <p role="status" className="text-stone-500">
                Cargando las estadísticas…
              </p>
            }
          >
            <HostStats userId={user.id} searchParams={searchParams} />
          </Suspense>
        </div>
      )}
    </PanelShell>
  );
}
