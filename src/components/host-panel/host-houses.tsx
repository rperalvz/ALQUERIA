import Link from "next/link";

import { SuccessNotice } from "@/components/ui/success-notice";
import { formatPrice } from "@/lib/catalog/houses";
import {
  DELETED_PARAM,
  deleteHousePath,
  parseDeletedParam,
  type DeletedNotice,
} from "@/lib/houses/delete";
import { EDITED_PARAM, editHousePath, parseEditedParam } from "@/lib/houses/edit";
import { fetchOwnHouses, type OwnHouse, type OwnHousesResult } from "@/lib/houses/host-houses";
import { housePhotosPath } from "@/lib/houses/photo-path";
import { NEW_HOUSE_PATH, PUBLISHED_PARAM, parsePublishedParam } from "@/lib/houses/publish";
import { createClient } from "@/lib/supabase/server";

type SearchParams = Record<string, string | string[] | undefined>;

type HostHousesProps = Readonly<{
  userId: string;
  searchParams: Promise<SearchParams>;
}>;

/**
 * Casas del anfitrión, leídas en el servidor con su sesión. Lee cookies y
 * `searchParams`: debe renderizarse dentro de un `<Suspense>` (cacheComponents).
 */
export async function HostHouses({ userId, searchParams }: HostHousesProps) {
  const params = await searchParams;
  const supabase = await createClient();
  const result = await fetchOwnHouses(supabase, userId);

  return (
    <HostHousesView
      result={result}
      publishedId={parsePublishedParam(params[PUBLISHED_PARAM])}
      editedId={parseEditedParam(params[EDITED_PARAM])}
      deleted={parseDeletedParam(params[DELETED_PARAM])}
    />
  );
}

type HostHousesViewProps = Readonly<{
  result: OwnHousesResult;
  /** Casa recién publicada (de la URL), o `null`. */
  publishedId: string | null;
  /** Casa recién editada (de la URL), o `null`. */
  editedId: string | null;
  /** Resultado de eliminar una casa (de la URL), o `null`. */
  deleted?: DeletedNotice | null;
}>;

const PUBLISH_LINK_CLASS =
  "self-start rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800";

/** Vista de «Tus casas» (sin acceso a datos, para poder testearla). */
export function HostHousesView({ result, publishedId, editedId, deleted = null }: HostHousesViewProps) {
  // Solo se avisa si el id de la URL es de verdad una casa suya.
  const findOwn = (id: string | null) =>
    result.status === "ok" && id !== null ? result.houses.find((house) => house.id === id) : undefined;
  const published = findOwn(publishedId);
  const edited = findOwn(editedId);

  return (
    <div className="flex flex-col gap-6">
      {published === undefined ? null : (
        <SuccessNotice key={published.id}>
          Has publicado «{published.title}».{" "}
          <Link href={`/casas/${published.id}`} className="font-medium underline">
            Ver la ficha de la casa
          </Link>
          {" · "}
          <Link href={housePhotosPath(published.id)} className="font-medium underline">
            Añadir fotos
          </Link>
        </SuccessNotice>
      )}

      {edited === undefined ? null : (
        <SuccessNotice key={`edited-${edited.id}`}>
          Has guardado los cambios de «{edited.title}».{" "}
          <Link href={`/casas/${edited.id}`} className="font-medium underline">
            Ver la ficha de la casa
          </Link>
        </SuccessNotice>
      )}

      {deleted === null ? null : (
        <SuccessNotice key={`deleted-${deleted}`}>
          Has eliminado la casa.
          {deleted === "huerfana"
            ? " No hemos podido borrar todos sus archivos de fotos del almacenamiento: pueden quedar archivos sin usar."
            : ""}
        </SuccessNotice>
      )}

      <Link href={NEW_HOUSE_PATH} className={PUBLISH_LINK_CLASS}>
        Publicar una casa
      </Link>

      {result.status === "error" ? (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-4 text-red-800">
          No hemos podido cargar tus casas. Recarga la página o inténtalo de nuevo en unos minutos.
        </p>
      ) : result.houses.length === 0 ? (
        <p className="rounded-md border border-stone-200 bg-white p-6 text-stone-700">
          Aún no has publicado ninguna casa. Publica la primera para que aparezca en el catálogo y
          reciba reservas.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {result.houses.map((house) => (
            <li key={house.id}>
              <OwnHouseItem house={house} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function OwnHouseItem({ house }: Readonly<{ house: OwnHouse }>) {
  return (
    <article className="flex flex-col gap-1 rounded-lg border border-stone-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 className="text-lg font-semibold text-stone-900">
          <Link href={`/casas/${house.id}`} className="hover:underline">
            {house.title}
          </Link>
        </h3>
        {house.hasPhotos ? null : (
          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900">
            Sin fotos
          </span>
        )}
      </div>
      <p className="text-sm text-stone-600">{house.province}</p>
      <p className="text-sm text-stone-700">
        Hasta {house.maxGuests} {house.maxGuests === 1 ? "persona" : "personas"} · {house.bedrooms}{" "}
        {house.bedrooms === 1 ? "dormitorio" : "dormitorios"}
      </p>
      <p className="text-stone-900">
        <span className="font-bold">{formatPrice(house.pricePerNight)}</span>{" "}
        <span className="text-sm text-stone-600">/ noche</span>
      </p>
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm font-medium">
        <Link href={editHousePath(house.id)} className="text-emerald-800 underline">
          Editar<span className="sr-only"> {house.title}</span>
        </Link>
        <Link href={housePhotosPath(house.id)} className="text-emerald-800 underline">
          Fotos<span className="sr-only"> de {house.title}</span>
        </Link>
        <Link href={deleteHousePath(house.id)} className="text-red-800 underline">
          Eliminar<span className="sr-only"> {house.title}</span>
        </Link>
      </div>
    </article>
  );
}
