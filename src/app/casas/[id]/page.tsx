import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { HouseDetailView } from "@/components/house/house-detail";
import { loadHouse } from "@/lib/houses/load";
import { buildPageTitle } from "@/lib/site";

type HousePageProps = Readonly<{
  params: Promise<{ id: string }>;
}>;

/** Título de pestaña con el nombre de la casa; genérico si no existe o falla la lectura. */
export async function generateMetadata({ params }: HousePageProps): Promise<Metadata> {
  const { id } = await params;
  const result = await loadHouse(id);
  return {
    title: result.status === "ok" ? buildPageTitle(result.house.title) : buildPageTitle("Casa"),
  };
}

export default function HousePage({ params }: HousePageProps) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-6 py-8">
      <Link
        href="/"
        className="w-fit text-emerald-800 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
      >
        ← Volver al catálogo
      </Link>
      <Suspense
        fallback={
          <p role="status" className="text-stone-500">
            Cargando la casa…
          </p>
        }
      >
        <HouseDetailView params={params} />
      </Suspense>
    </main>
  );
}
