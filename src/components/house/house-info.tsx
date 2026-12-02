import { houseTags } from "@/components/catalog/house-card";
import { formatPrice } from "@/lib/catalog/houses";
import type { HouseDetail } from "@/lib/houses/detail";

type HouseInfoProps = Readonly<{
  house: HouseDetail;
  /** Nombre del anfitrión, o `null` si no se ha podido leer (se omite). */
  hostName: string | null;
}>;

/** Datos principales de la ficha: título, provincia, descripción, capacidad y servicios. */
export function HouseInfo({ house, hostName }: HouseInfoProps) {
  const tags = houseTags({ ...house, mainPhotoPath: null });
  const description = house.description.trim();

  return (
    <section aria-labelledby="house-title" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 id="house-title" className="text-3xl font-bold tracking-tight text-stone-900">
          {house.title}
        </h1>
        <p className="text-stone-600">{house.province}</p>
        {hostName === null ? null : <p className="text-sm text-stone-600">Anfitrión: {hostName}</p>}
      </div>

      <p className="text-stone-900">
        <span className="text-2xl font-bold">{formatPrice(house.pricePerNight)}</span>{" "}
        <span className="text-stone-600">/ noche</span>
      </p>

      <ul className="flex flex-wrap gap-x-6 gap-y-1 text-stone-700">
        <li>
          Hasta {house.maxGuests} {house.maxGuests === 1 ? "persona" : "personas"}
        </li>
        <li>
          {house.bedrooms} {house.bedrooms === 1 ? "dormitorio" : "dormitorios"}
        </li>
      </ul>

      {tags.length > 0 ? (
        <ul aria-label="Servicios" className="flex flex-wrap gap-2">
          {tags.map((tag) => (
            <li
              key={tag}
              className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-sm font-medium text-emerald-800"
            >
              {tag}
            </li>
          ))}
        </ul>
      ) : null}

      {description === "" ? null : (
        <div className="flex flex-col gap-2">
          <h2 className="text-xl font-semibold text-stone-900">Descripción</h2>
          <p className="whitespace-pre-line text-stone-700">{description}</p>
        </div>
      )}
    </section>
  );
}
