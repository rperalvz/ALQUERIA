import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { PanelShell } from "@/components/auth/panel-shell";
import { DeleteHouse } from "@/components/host-panel/delete-house";
import { HOST_HOME_PATH } from "@/lib/auth/access";
import { buildPageTitle } from "@/lib/site";

export const metadata: Metadata = {
  title: buildPageTitle("Eliminar casa"),
  robots: { index: false },
};

type DeleteHousePageProps = Readonly<{
  params: Promise<{ id: string }>;
}>;

/**
 * Confirmación de eliminar una casa (T18, H-03; solo anfitriones, comprobado en
 * el servidor por PanelShell; el `id` se valida con zod y solo se muestran casas
 * del propio anfitrión; la Server Action y la política RLS de DELETE vuelven a
 * comprobarlo). Un visitante sin sesión ya lo redirige el proxy al login.
 */
export default function DeleteHousePage({ params }: DeleteHousePageProps) {
  return (
    <PanelShell role="host" returnTo={HOST_HOME_PATH}>
      {(user) => (
        <section aria-labelledby="delete-house-title" className="flex flex-col gap-6">
          <div className="flex flex-col gap-1">
            <Link href={HOST_HOME_PATH} className="text-sm font-medium text-emerald-800 underline">
              Volver al panel
            </Link>
            <h1 id="delete-house-title" className="text-3xl font-bold tracking-tight text-emerald-800">
              Eliminar casa
            </h1>
          </div>
          <Suspense
            fallback={
              <p role="status" className="text-stone-500">
                Cargando la casa…
              </p>
            }
          >
            <DeleteHouse userId={user.id} params={params} />
          </Suspense>
        </section>
      )}
    </PanelShell>
  );
}
