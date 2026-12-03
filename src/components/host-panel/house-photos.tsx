import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { DeletePhotoForm } from "@/components/host-panel/delete-photo-form";
import { PhotoUploader } from "@/components/host-panel/photo-uploader";
import { CancelSuccess } from "@/components/my-bookings/cancel-success";
import { HOST_HOME_PATH } from "@/lib/auth/access";
import { buildPhotoUrl } from "@/lib/catalog/houses";
import { getSupabaseEnv } from "@/lib/env";
import { editHousePath } from "@/lib/houses/edit";
import { MAX_PHOTOS_PER_HOUSE } from "@/lib/houses/photo-limits";
import {
  PHOTO_DELETED_PARAM,
  parsePhotoDeletedParam,
  type PhotoDeletedNotice,
} from "@/lib/houses/photo-path";
import { hasPhotoSlot } from "@/lib/houses/photo-position";
import { fetchHousePhotos, type HousePhotosResult } from "@/lib/houses/photo-queries";
import { createClient } from "@/lib/supabase/server";

type SearchParams = Record<string, string | string[] | undefined>;

type HousePhotosProps = Readonly<{
  userId: string;
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}>;

/**
 * Fotos de una casa del anfitrión, leídas en el servidor con su sesión. Lee
 * `params`, `searchParams` y cookies: debe renderizarse dentro de un
 * `<Suspense>` (cacheComponents).
 */
export async function HousePhotos({ userId, params, searchParams }: HousePhotosProps) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const supabase = await createClient();
  const result = await fetchHousePhotos(supabase, userId, id);
  return (
    <HousePhotosView
      result={result}
      supabaseUrl={getSupabaseEnv().url}
      deletedNotice={parsePhotoDeletedParam(query[PHOTO_DELETED_PARAM])}
    />
  );
}

type HousePhotosViewProps = Readonly<{
  result: HousePhotosResult;
  /** URL base del proyecto de Supabase (para la URL pública de las fotos). */
  supabaseUrl: string;
  /** Aviso del último borrado (de la URL), o `null`. */
  deletedNotice: PhotoDeletedNotice | null;
}>;

/** Vista de la gestión de fotos (sin acceso a datos, para poder testearla). */
export function HousePhotosView({ result, supabaseUrl, deletedNotice }: HousePhotosViewProps) {
  if (result.status === "error") {
    return (
      <Notice tone="error">
        No hemos podido cargar las fotos de la casa. Recarga la página o inténtalo de nuevo en unos
        minutos.
      </Notice>
    );
  }
  if (result.status === "not_found") {
    return (
      <Notice tone="info">
        No hemos encontrado esa casa entre las tuyas. Comprueba el enlace o elige la casa desde
        «Tus casas».
      </Notice>
    );
  }

  const { house } = result;
  const total = house.photos.length;

  return (
    <div className="flex flex-col gap-6">
      {deletedNotice === "ok" ? <CancelSuccess>La foto se ha borrado.</CancelSuccess> : null}
      {deletedNotice === "huerfana" ? (
        <p role="status" className="rounded-md border border-amber-300 bg-amber-50 p-4 text-amber-900">
          La foto se ha quitado de la casa, pero no se ha podido eliminar su archivo del
          almacenamiento y queda sin usar. No se muestra en ningún sitio.
        </p>
      ) : null}

      <p className="text-stone-700">
        <span className="font-medium">
          {total} de {MAX_PHOTOS_PER_HOUSE} fotos.
        </span>{" "}
        La primera es la portada que se ve en el catálogo.{" "}
        <Link href={`/casas/${house.id}`} className="font-medium text-emerald-800 underline">
          Ver la ficha de la casa
        </Link>
        {" · "}
        <Link href={editHousePath(house.id)} className="font-medium text-emerald-800 underline">
          Editar los datos de la casa
        </Link>
        .
      </p>

      {hasPhotoSlot(total) ? (
        <PhotoUploader houseId={house.id} existingCount={total} />
      ) : (
        <p role="status" className="rounded-md border border-stone-200 bg-white p-4 text-stone-800">
          Esta casa ya tiene {MAX_PHOTOS_PER_HOUSE} fotos, que es el máximo. Borra alguna para
          añadir otra.
        </p>
      )}

      {total === 0 ? (
        <p className="rounded-md border border-stone-200 bg-white p-6 text-stone-700">
          Esta casa aún no tiene fotos. Mientras tanto se muestra una imagen genérica en el catálogo
          y en la ficha.
        </p>
      ) : (
        <ol aria-label={`Fotos de ${house.title}`} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {house.photos.map((photo, index) => (
            <li
              key={photo.id}
              className="flex flex-col gap-3 rounded-lg border border-stone-200 bg-white p-3 shadow-sm"
            >
              <div className="relative aspect-[4/3] overflow-hidden rounded-md bg-stone-100">
                {/* Las fotos ya son WebP optimizados al subirlas: sin optimizador de Next. */}
                <Image
                  src={buildPhotoUrl(supabaseUrl, photo.path)}
                  alt={`${house.title}: foto ${index + 1} de ${total}`}
                  fill
                  unoptimized
                  sizes="(min-width: 1024px) 20rem, (min-width: 640px) 50vw, 100vw"
                  className="object-cover"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-stone-900">
                  Foto {index + 1}
                  {index === 0 ? (
                    <span className="ml-2 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-900">
                      Portada
                    </span>
                  ) : null}
                </p>
                <DeletePhotoForm houseId={house.id} photoId={photo.id} label={`Foto ${index + 1}`} />
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** Aviso con enlace de vuelta al panel. */
function Notice({ tone, children }: Readonly<{ tone: "info" | "error"; children: ReactNode }>) {
  const classes =
    tone === "error"
      ? "border-red-200 bg-red-50 text-red-800"
      : "border-stone-200 bg-white text-stone-800";
  return (
    <div className={`flex flex-col gap-3 rounded-md border p-4 ${classes}`}>
      <p role={tone === "error" ? "alert" : "status"}>{children}</p>
      <Link href={HOST_HOME_PATH} className="self-start font-medium text-emerald-800 underline">
        Volver al panel
      </Link>
    </div>
  );
}
