import type { Metadata } from "next";
import Link from "next/link";

import { buildPageTitle } from "@/lib/site";

export const metadata: Metadata = {
  title: buildPageTitle("Página no encontrada"),
};

/** 404 general (la ficha de una casa tiene el suyo en `casas/[id]/not-found.tsx`). */
export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-start justify-center gap-4 px-6 py-16">
      <h1 className="text-2xl font-bold text-stone-900">Página no encontrada</h1>
      <p className="text-stone-700">La página que buscas no existe o ha cambiado de dirección.</p>
      <Link href="/" className="font-medium text-emerald-800 hover:underline">
        Ver todas las casas
      </Link>
    </main>
  );
}
