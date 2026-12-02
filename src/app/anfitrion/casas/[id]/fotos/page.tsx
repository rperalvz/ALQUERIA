import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { PanelShell } from "@/components/auth/panel-shell";
import { HousePhotos } from "@/components/host-panel/house-photos";
import { HOST_HOME_PATH } from "@/lib/auth/access";
import { buildPageTitle } from "@/lib/site";

export const metadata: Metadata = {
  title: buildPageTitle("Fotos de la casa"),
  robots: { index: false },
};

type HousePhotosPageProps = Readonly<{
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}>;

/**
 * Gestión de las fotos de una casa (solo anfitriones, comprobado en el
 * servidor por PanelShell; el `id` se valida con zod y solo se muestran casas
 * del propio anfitrión; las Server Actions y las políticas de Storage vuelven
 * a comprobarlo). Un visitante sin sesión ya lo redirige el proxy al login.
 */
export default function HousePhotosPage({ params, searchParams }: HousePhotosPageProps) {
  return (
    <PanelShell role="host" returnTo={HOST_HOME_PATH}>
      {(user) => (
        <section aria-labelledby="house-photos-title" className="flex flex-col gap-6">
          <div className="flex flex-col gap-1">
            <Link href={HOST_HOME_PATH} className="text-sm font-medium text-emerald-800 underline">
              Volver al panel
            </Link>
            <h1 id="house-photos-title" className="text-3xl font-bold tracking-tight text-emerald-800">
              Fotos de la casa
            </h1>
          </div>
          <Suspense
            fallback={
              <p role="status" className="text-stone-500">
                Cargando las fotos…
              </p>
            }
          >
            <HousePhotos userId={user.id} params={params} searchParams={searchParams} />
          </Suspense>
        </section>
      )}
    </PanelShell>
  );
}
