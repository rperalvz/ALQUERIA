import Image from "next/image";
import Link from "next/link";

import { buildPhotoUrl, formatPrice, type CatalogHouse } from "@/lib/catalog/houses";

type HouseCardProps = Readonly<{
  house: CatalogHouse;
  /** URL base del proyecto de Supabase (para construir la URL pública de la foto). */
  supabaseUrl: string;
}>;

/** Etiquetas de servicios que tiene la casa (mascotas, piscina, wifi). */
export function houseTags(house: CatalogHouse): string[] {
  const tags: string[] = [];
  if (house.petsAllowed) tags.push("Mascotas");
  if (house.hasPool) tags.push("Piscina");
  if (house.hasWifi) tags.push("Wifi");
  return tags;
}

/** Tarjeta de una casa en el catálogo. */
export function HouseCard({ house, supabaseUrl }: HouseCardProps) {
  const tags = houseTags(house);

  return (
    <article className="flex w-full flex-col overflow-hidden rounded-lg border border-stone-200 bg-white shadow-sm">
      <div className="relative aspect-[4/3] w-full bg-stone-100">
        {house.mainPhotoPath === null ? (
          <div
            role="img"
            aria-label={`${house.title}: sin foto disponible`}
            className="flex h-full w-full items-center justify-center text-sm text-stone-500"
          >
            Sin foto
          </div>
        ) : (
          // Las fotos ya están optimizadas (webp) al subirlas: no hace falta
          // pasarlas otra vez por el optimizador de imágenes de Next.
          <Image
            src={buildPhotoUrl(supabaseUrl, house.mainPhotoPath)}
            alt={`Foto de ${house.title}`}
            fill
            unoptimized
            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            className="object-cover"
          />
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="text-lg font-semibold text-stone-900">
          <Link
            href={`/casas/${house.id}`}
            className="hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
          >
            {house.title}
          </Link>
        </h3>
        <p className="text-sm text-stone-600">{house.province}</p>
        <p className="text-sm text-stone-700">
          Hasta {house.maxGuests} {house.maxGuests === 1 ? "persona" : "personas"} ·{" "}
          {house.bedrooms} {house.bedrooms === 1 ? "dormitorio" : "dormitorios"}
        </p>
        {tags.length > 0 ? (
          <ul aria-label="Servicios" className="flex flex-wrap gap-2">
            {tags.map((tag) => (
              <li
                key={tag}
                className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800"
              >
                {tag}
              </li>
            ))}
          </ul>
        ) : null}
        <p className="mt-auto pt-2 text-stone-900">
          <span className="text-lg font-bold">{formatPrice(house.pricePerNight)}</span>{" "}
          <span className="text-sm text-stone-600">/ noche</span>
        </p>
      </div>
    </article>
  );
}
