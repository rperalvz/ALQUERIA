import type { Metadata } from "next";

import { PanelShell } from "@/components/auth/panel-shell";
import { GUEST_HOME_PATH } from "@/lib/auth/access";
import { buildPageTitle } from "@/lib/site";

export const metadata: Metadata = {
  title: buildPageTitle("Mis reservas"),
  robots: { index: false },
};

export default function MyBookingsPage() {
  return (
    <PanelShell role="guest" returnTo={GUEST_HOME_PATH}>
      {(user) => (
        <section className="flex flex-col gap-3">
          <h1 className="text-3xl font-bold tracking-tight text-emerald-800">Mis reservas</h1>
          <p className="text-stone-700">Hola, {user.fullName}.</p>
          <p className="text-stone-600">
            Aquí podrás ver y cancelar tus reservas y valorar tus estancias. Próximamente.
          </p>
        </section>
      )}
    </PanelShell>
  );
}
