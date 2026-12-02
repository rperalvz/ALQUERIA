import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { PanelShell } from "@/components/auth/panel-shell";
import { ReviewStay } from "@/components/review/review-stay";
import { GUEST_HOME_PATH } from "@/lib/auth/access";
import { buildPageTitle } from "@/lib/site";

export const metadata: Metadata = {
  title: buildPageTitle("Valorar estancia"),
  robots: { index: false },
};

type ReviewPageProps = Readonly<{
  params: Promise<{ id: string }>;
}>;

/**
 * Valorar una estancia terminada (solo inquilinos, comprobado en el servidor
 * por PanelShell; la Server Action vuelve a comprobarlo). Un visitante sin
 * sesión ya lo redirige el proxy al login con esta misma ruta como `next`.
 */
export default function ReviewPage({ params }: ReviewPageProps) {
  return (
    <PanelShell role="guest" returnTo={GUEST_HOME_PATH}>
      {(user) => (
        <section aria-labelledby="review-title" className="flex max-w-2xl flex-col gap-6">
          <div className="flex flex-col gap-1">
            <Link href={GUEST_HOME_PATH} className="text-sm font-medium text-emerald-800 underline">
              Volver a «Mis reservas»
            </Link>
            <h1 id="review-title" className="text-3xl font-bold tracking-tight text-emerald-800">
              Valorar tu estancia
            </h1>
            <p className="text-stone-700">
              Tu nota y tu comentario se publicarán en la ficha de la casa para ayudar a otros
              huéspedes.
            </p>
          </div>
          <Suspense
            fallback={
              <p role="status" className="text-stone-500">
                Cargando la reserva…
              </p>
            }
          >
            <ReviewStay userId={user.id} params={params} />
          </Suspense>
        </section>
      )}
    </PanelShell>
  );
}
