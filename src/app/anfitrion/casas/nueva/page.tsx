import type { Metadata } from "next";
import Link from "next/link";

import { PanelShell } from "@/components/auth/panel-shell";
import { PublishHouseForm } from "@/components/host-panel/publish-house-form";
import { HOST_HOME_PATH } from "@/lib/auth/access";
import { NEW_HOUSE_PATH } from "@/lib/houses/publish";
import { buildPageTitle } from "@/lib/site";

export const metadata: Metadata = {
  title: buildPageTitle("Publicar una casa"),
  robots: { index: false },
};

/**
 * Formulario de publicar casa (solo anfitriones, comprobado en el servidor por
 * PanelShell; la Server Action vuelve a comprobarlo).
 */
export default function NewHousePage() {
  return (
    <PanelShell role="host" returnTo={NEW_HOUSE_PATH}>
      {() => (
        <section aria-labelledby="new-house-title" className="flex max-w-2xl flex-col gap-6">
          <div className="flex flex-col gap-1">
            <Link href={HOST_HOME_PATH} className="text-sm font-medium text-emerald-800 underline">
              Volver al panel
            </Link>
            <h1 id="new-house-title" className="text-3xl font-bold tracking-tight text-emerald-800">
              Publicar una casa
            </h1>
            <p className="text-stone-700">
              La casa aparecerá en el catálogo en cuanto la publiques. Las fotos se añaden después,
              desde «Fotos» en «Tus casas»; mientras tanto se mostrará una imagen genérica.
            </p>
          </div>
          <PublishHouseForm />
        </section>
      )}
    </PanelShell>
  );
}
