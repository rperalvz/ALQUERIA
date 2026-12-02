import { Suspense } from "react";

import { Catalog } from "@/components/catalog/catalog";
import type { RawSearchParams } from "@/lib/catalog/filters";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";

type HomeProps = Readonly<{
  searchParams: Promise<RawSearchParams>;
}>;

export default function Home({ searchParams }: HomeProps) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-6 py-8">
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold tracking-tight text-emerald-800">{SITE_NAME}</h1>
        <p className="text-stone-600">{SITE_DESCRIPTION}</p>
      </div>
      <Suspense
        fallback={
          <p role="status" className="text-stone-500">
            Cargando casas…
          </p>
        }
      >
        <Catalog searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
