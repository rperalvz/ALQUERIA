import Link from "next/link";

import { MAX_GUESTS_FILTER, MAX_PROVINCE_LENGTH, type CatalogFilters } from "@/lib/catalog/filters";

type FilterFormProps = Readonly<{
  filters: CatalogFilters;
  /** Provincias con casas; `null` si no se pudieron leer (se usa un campo de texto). */
  provinces: readonly string[] | null;
  /** Hoy en Europe/Madrid (AAAA-MM-DD): fecha mínima de entrada. */
  today: string;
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
 */
export function FilterForm({ filters, provinces, today }: FilterFormProps) {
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
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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

        <div>
          <label htmlFor="filter-max-price" className={labelClass}>
            Precio máximo por noche (€)
          </label>
          <input
            id="filter-max-price"
            name="max_price"
            type="number"
            inputMode="decimal"
            min={1}
            step="0.01"
            defaultValue={filters.maxPrice ?? ""}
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
        <legend className={labelClass}>Disponibilidad (indica entrada y salida)</legend>
        <div className="grid gap-4 sm:grid-cols-2 lg:max-w-xl">
          <div>
            <label htmlFor="filter-check-in" className="mb-1 block text-xs text-stone-600">
              Entrada
            </label>
            <input
              id="filter-check-in"
              name="check_in"
              type="date"
              min={today}
              defaultValue={filters.dates?.checkIn ?? ""}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="filter-check-out" className="mb-1 block text-xs text-stone-600">
              Salida
            </label>
            <input
              id="filter-check-out"
              name="check_out"
              type="date"
              min={today}
              defaultValue={filters.dates?.checkOut ?? ""}
              className={inputClass}
            />
          </div>
        </div>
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
