import Image from "next/image";

import { buildPhotoUrl } from "@/lib/catalog/houses";

type PhotoGalleryProps = Readonly<{
  title: string;
  photoPaths: readonly string[];
  /** URL base del proyecto de Supabase (para construir la URL pública de las fotos). */
  supabaseUrl: string;
}>;

const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700";

/**
 * Galería de la ficha: tira horizontal con ajuste de desplazamiento (se maneja
 * con el dedo o el teclado) y miniaturas que son enlaces a cada foto (`#foto-n`),
 * así que funciona sin JavaScript. Sin fotos muestra un marcador de posición.
 */
export function PhotoGallery({ title, photoPaths, supabaseUrl }: PhotoGalleryProps) {
  if (photoPaths.length === 0) {
    return (
      <div
        role="img"
        aria-label={`${title}: sin fotos disponibles`}
        className="flex aspect-[16/9] w-full items-center justify-center rounded-lg bg-stone-100 text-stone-500"
      >
        Sin fotos
      </div>
    );
  }

  const total = photoPaths.length;

  return (
    <section aria-label={`Fotos de ${title}`} className="flex flex-col gap-3">
      <ol
        tabIndex={0}
        aria-label={`Galería de fotos (${total})`}
        className={`flex snap-x snap-mandatory overflow-x-auto rounded-lg bg-stone-100 ${FOCUS_RING}`}
      >
        {photoPaths.map((path, index) => (
          <li
            key={path}
            id={`foto-${index + 1}`}
            className="relative aspect-[16/9] w-full shrink-0 snap-center"
          >
            {/* Las fotos ya están optimizadas (webp) al subirlas: sin optimizador de Next. */}
            <Image
              src={buildPhotoUrl(supabaseUrl, path)}
              alt={`${title}: foto ${index + 1} de ${total}`}
              fill
              unoptimized
              priority={index === 0}
              sizes="(min-width: 1024px) 64rem, 100vw"
              className="object-cover"
            />
          </li>
        ))}
      </ol>

      {total > 1 ? (
        <ul aria-label="Miniaturas" className="flex flex-wrap gap-2">
          {photoPaths.map((path, index) => (
            <li key={path}>
              <a
                href={`#foto-${index + 1}`}
                aria-label={`Ver foto ${index + 1} de ${total}`}
                className={`relative block h-16 w-24 overflow-hidden rounded-md border border-stone-200 bg-stone-100 hover:opacity-80 ${FOCUS_RING}`}
              >
                <Image
                  src={buildPhotoUrl(supabaseUrl, path)}
                  alt=""
                  fill
                  unoptimized
                  sizes="6rem"
                  className="object-cover"
                />
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
