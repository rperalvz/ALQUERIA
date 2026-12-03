import { connection } from "next/server";

import { FilterForm } from "@/components/catalog/filter-form";
import { HouseCard } from "@/components/catalog/house-card";
import { parseCatalogFilters, type RawSearchParams } from "@/lib/catalog/filters";
import { buildPriceHistogram } from "@/lib/catalog/price-histogram";
import { fetchCatalog, fetchProvinces } from "@/lib/catalog/queries";
import { todayMadrid } from "@/lib/dates";
import { getSupabaseEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

type CatalogProps = Readonly<{
  searchParams: Promise<RawSearchParams>;
}>;

/**
 * Filtros + resultados del catálogo. Lee `searchParams` y cookies, así que
 * debe renderizarse dentro de un `<Suspense>` (cacheComponents).
 */
export async function Catalog({ searchParams }: CatalogProps) {
  // «Hoy» cambia cada día: se calcula en cada petición, nunca en el prerender
  // (sin esto Next avisa del uso de `new Date()` al prerenderizar `/`).
  await connection();
  const rawParams = await searchParams;
  const today = todayMadrid();
  const { filters, warnings } = parseCatalogFilters(rawParams, today);

  const supabase = await createClient();
  const [catalog, provinces] = await Promise.all([
    fetchCatalog(supabase, filters),
    fetchProvinces(supabase),
  ]);
  const { url: supabaseUrl } = getSupabaseEnv();
  // Histograma con los precios reales de las casas que cumplen el resto de filtros.
  const priceSamples = catalog.status === "ok" ? catalog.priceSamples : null;
  const priceHistogram = priceSamples === null ? null : buildPriceHistogram(priceSamples);

  return (
    <div className="flex flex-col gap-6">
      <FilterForm
        filters={filters}
        provinces={provinces.status === "ok" ? provinces.provinces : null}
        today={today}
        priceHistogram={priceHistogram}
        priceHistogramError={priceSamples === null}
      />

      {warnings.length > 0 ? (
        <div role="status" className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-medium">Algunos filtros no se han aplicado:</p>
          <ul className="list-disc pl-5">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <section aria-labelledby="catalog-results-title" className="flex flex-col gap-4">
        <h2 id="catalog-results-title" className="text-xl font-semibold text-stone-900">
          Nuestras casas
        </h2>

        {catalog.status === "error" ? (
          <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-4 text-red-800">
            No hemos podido cargar las casas. Inténtalo de nuevo en unos minutos.
          </p>
        ) : catalog.houses.length === 0 ? (
          <p role="status" className="rounded-md border border-stone-200 bg-white p-6 text-stone-700">
            Ninguna casa coincide con tu búsqueda. Prueba a quitar algún filtro.
          </p>
        ) : (
          <>
            <p role="status" className="text-sm text-stone-600">
              {catalog.houses.length} {catalog.houses.length === 1 ? "casa encontrada" : "casas encontradas"}
            </p>
            <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {catalog.houses.map((house) => (
                <li key={house.id} className="flex">
                  <HouseCard house={house} supabaseUrl={supabaseUrl} />
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
