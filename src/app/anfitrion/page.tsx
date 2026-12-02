import type { Metadata } from "next";

import { PanelShell } from "@/components/auth/panel-shell";
import { HOST_HOME_PATH } from "@/lib/auth/access";
import { buildPageTitle } from "@/lib/site";

export const metadata: Metadata = {
  title: buildPageTitle("Panel del anfitrión"),
  robots: { index: false },
};

export default function HostDashboardPage() {
  return (
    <PanelShell role="host" returnTo={HOST_HOME_PATH}>
      {(user) => (
        <section className="flex flex-col gap-3">
          <h1 className="text-3xl font-bold tracking-tight text-emerald-800">
            Panel del anfitrión
          </h1>
          <p className="text-stone-700">Hola, {user.fullName}.</p>
          <p className="text-stone-600">
            Aquí podrás ver las reservas de tus casas, publicar casas nuevas y consultar tus
            estadísticas. Próximamente.
          </p>
        </section>
      )}
    </PanelShell>
  );
}
