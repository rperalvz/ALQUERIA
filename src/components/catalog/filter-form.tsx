import Link from "next/link";

import { PriceHistogramTable } from "@/components/catalog/price-histogram-table";
import { PriceRangeFilter } from "@/components/catalog/price-range-filter";
import { DateRangeFields } from "@/components/dates/date-range-fields";
import { MAX_GUESTS_FILTER, MAX_PROVINCE_LENGTH, type CatalogFilters } from "@/lib/catalog/filters";
import type { PriceHistogram } from "@/lib/catalog/price-histogram";

type FilterFormProps = Readonly<{
  filters: CatalogFilters;
  /** Provincias con casas; `null` si no se pudieron leer (se usa un campo de texto). */
  provinces: readonly string[] | null;
  /** Hoy en Europe/Madrid (AAAA-MM-DD): fecha mínima de entrada. */
  today: string;
  /** Histograma de precios reales (casas que cumplen el resto de filtros); `null` si no hay casas. */
  priceHistogram: PriceHistogram | null;
  /** `true` si no se pudieron leer los precios del histograma. */
  priceHistogramError: boolean;
}>;

const inputClass =
  "w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-700";
const labelClass = "mb-1 block text-sm font-medium text-stone-700";

/**
 * Filtros del catálogo. Es un `<form method="get">`: funciona sin JavaScript y
 * deja los filtros en la URL (se pueden compartir). Los campos vacíos se
 * ignoran al leer la URL.
 *
 * La provincia es un desplegable con las provincias que tienen casas (evita
 * erratas y tildes distintas, que con igualdad exacta no encontrarían nada).
 * Si la URL trae una provincia que no está en la lista se mantiene como opción.
 *
 * El precio es un rango (`min_price`, `max_price`): sin JavaScript son dos campos
 * numéricos con el histograma; con JavaScript se añade el deslizador.
 */
export function FilterForm({
  filters,
  provinces,
  today,
  priceHistogram,
  priceHistogramError,
}: FilterFormProps) {
  const provinceOptions =
    provinces === null
      ? null
      : filters.province !== null && !provinces.includes(filters.province)
        ? [...provinces, filters.province]
        : provinces;

  return (
    <form
      method="get"
      action="/"
      aria-label="Filtros del catálogo"
      className="flex flex-col gap-4 rounded-lg border border-stone-200 bg-white p-4"
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label htmlFor="filter-province" className={labelClass}>
            Provincia
          </label>
          {provinceOptions === null ? (
            <input
              id="filter-province"
              name="province"
              type="text"
              maxLength={MAX_PROVINCE_LENGTH}
              defaultValue={filters.province ?? ""}
              className={inputClass}
            />
          ) : (
            <select
              id="filter-province"
              name="province"
              defaultValue={filters.province ?? ""}
              className={inputClass}
            >
              <option value="">Todas</option>
              {provinceOptions.map((province) => (
                <option key={province} value={province}>
                  {province}
                </option>
              ))}
            </select>
          )}
        </div>

        <div>
          <label htmlFor="filter-guests" className={labelClass}>
            Personas
          </label>
          <input
            id="filter-guests"
            name="guests"
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_GUESTS_FILTER}
            step={1}
            defaultValue={filters.guests ?? ""}
            className={inputClass}
          />
        </div>

        <fieldset className="min-w-0">
          <legend className={labelClass}>Servicios</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-1 py-1.5">
            <label className="flex items-center gap-2 text-sm text-stone-700">
              <input type="checkbox" name="pets" value="true" defaultChecked={filters.pets} />
              Mascotas
            </label>
            <label className="flex items-center gap-2 text-sm text-stone-700">
              <input type="checkbox" name="pool" value="true" defaultChecked={filters.pool} />
              Piscina
            </label>
            <label className="flex items-center gap-2 text-sm text-stone-700">
              <input type="checkbox" name="wifi" value="true" defaultChecked={filters.wifi} />
              Wifi
            </label>
          </div>
        </fieldset>
      </div>

      <fieldset className="min-w-0">
        <legend className={labelClass}>Precio por noche (deja vacío un campo para no limitarlo)</legend>
        {/* La key remonta el filtro cuando cambia el rango de la URL (p. ej.
            «Limpiar filtros»), para no conservar el estado anterior. */}
        <PriceRangeFilter
          key={`${filters.minPrice ?? ""}|${filters.maxPrice ?? ""}`}
          histogram={priceHistogram}
          histogramError={priceHistogramError}
          defaultMin={filters.minPrice}
          defaultMax={filters.maxPrice}
          inputClassName={inputClass}
          labelClassName="block text-xs text-stone-600"
        >
          {priceHistogram !== null ? <PriceHistogramTable histogram={priceHistogram} /> : null}
        </PriceRangeFilter>
      </fieldset>

      <fieldset className="min-w-0">
        <legend className={labelClass}>Disponibilidad (indica entrada y salida)</legend>
        {/* La key remonta las fechas cuando cambian los filtros de la URL (p. ej.
            «Limpiar filtros»), para no conservar el estado anterior. */}
        <DateRangeFields
          key={`${filters.dates?.checkIn ?? ""}|${filters.dates?.checkOut ?? ""}`}
          className="grid gap-4 sm:grid-cols-2 lg:max-w-xl"
          today={today}
          defaultCheckIn={filters.dates?.checkIn ?? ""}
          defaultCheckOut={filters.dates?.checkOut ?? ""}
          checkIn={{ id: "filter-check-in", name: "check_in", label: "Entrada" }}
          checkOut={{ id: "filter-check-out", name: "check_out", label: "Salida" }}
          labelClassName="block text-xs text-stone-600"
          inputClassName={inputClass}
        />
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
        >
          Buscar
        </button>
        <Link
          href="/"
          className="rounded-md px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
        >
          Limpiar filtros
        </Link>
      </div>
    </form>
  );
}
