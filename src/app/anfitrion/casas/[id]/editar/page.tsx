import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { PanelShell } from "@/components/auth/panel-shell";
import { EditHouse } from "@/components/host-panel/edit-house";
import { HOST_HOME_PATH } from "@/lib/auth/access";
import { buildPageTitle } from "@/lib/site";

export const metadata: Metadata = {
  title: buildPageTitle("Editar casa"),
  robots: { index: false },
};

type EditHousePageProps = Readonly<{
  params: Promise<{ id: string }>;
}>;

/**
 * Edición de una casa (solo anfitriones, comprobado en el servidor por
 * PanelShell; el `id` se valida con zod y solo se muestran casas del propio
 * anfitrión; la Server Action y la política RLS de UPDATE vuelven a
 * comprobarlo). Un visitante sin sesión ya lo redirige el proxy al login.
 */
export default function EditHousePage({ params }: EditHousePageProps) {
  return (
    <PanelShell role="host" returnTo={HOST_HOME_PATH}>
      {(user) => (
        <section aria-labelledby="edit-house-title" className="flex flex-col gap-6">
          <div className="flex flex-col gap-1">
            <Link href={HOST_HOME_PATH} className="text-sm font-medium text-emerald-800 underline">
              Volver al panel
            </Link>
            <h1 id="edit-house-title" className="text-3xl font-bold tracking-tight text-emerald-800">
              Editar casa
            </h1>
          </div>
          <Suspense
            fallback={
              <p role="status" className="text-stone-500">
                Cargando la casa…
              </p>
            }
          >
            <EditHouse userId={user.id} params={params} />
          </Suspense>
        </section>
      )}
    </PanelShell>
  );
}
