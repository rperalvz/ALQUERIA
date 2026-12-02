import { z } from "zod";

/** Columnas de `reviews` que muestra la ficha de una casa. */
export const REVIEWS_SELECT = "id, guest_id, rating, comment, created_at";

/** Nombre que se muestra cuando no se puede leer el del autor de una valoración. */
export const UNKNOWN_AUTHOR_NAME = "Huésped";

const reviewRowSchema = z.object({
  id: z.string().min(1),
  guest_id: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  comment: z.string(),
  created_at: z.iso.datetime({ offset: true }),
});

/** Valoración tal y como llega de la base de datos (sin el nombre del autor). */
export type Review = Readonly<{
  id: string;
  guestId: string;
  rating: number;
  /** Puede ser cadena vacía (V-03 permite 0 caracteres). */
  comment: string;
  createdAt: string;
}>;

/** Valoración lista para mostrar, con el nombre de su autor. */
export type ReviewView = Review & Readonly<{ authorName: string }>;

/** Ordena de más reciente a más antigua (desempate por id). No modifica la entrada. */
export function sortReviewsNewestFirst<T extends Review>(reviews: readonly T[]): T[] {
  return [...reviews].sort(
    (a, b) =>
      Date.parse(b.createdAt) - Date.parse(a.createdAt) || a.id.localeCompare(b.id),
  );
}

/**
 * Convierte las filas de Supabase en valoraciones, de más reciente a más antigua.
 * @returns `null` si alguna fila no tiene el formato esperado (se trata como error).
 */
export function parseReviewRows(rows: unknown): Review[] | null {
  const parsed = z.array(reviewRowSchema).safeParse(rows);
  if (!parsed.success) {
    return null;
  }
  return sortReviewsNewestFirst(
    parsed.data.map((row) => ({
      id: row.id,
      guestId: row.guest_id,
      rating: row.rating,
      comment: row.comment,
      createdAt: row.created_at,
    })),
  );
}

const nameRowsSchema = z.array(z.object({ id: z.string().min(1), full_name: z.string() }));

/**
 * Mapa id → nombre a partir de las filas de la vista `public.profile_names`.
 * @returns `null` si el formato no es el esperado.
 */
export function parseProfileNames(rows: unknown): Map<string, string> | null {
  const parsed = nameRowsSchema.safeParse(rows);
  if (!parsed.success) {
    return null;
  }
  return new Map(parsed.data.map((row) => [row.id, row.full_name.trim()]));
}

/** Nombre visible de un usuario, o `null` si no se conoce o está vacío. */
export function lookupName(
  names: ReadonlyMap<string, string> | null,
  id: string,
): string | null {
  const name = names?.get(id);
  return name ? name : null;
}

/**
 * Añade a cada valoración el nombre de su autor. Si no se puede leer
 * (`names` nulo, autor ausente o vacío) usa {@link UNKNOWN_AUTHOR_NAME}.
 */
export function attachAuthorNames(
  reviews: readonly Review[],
  names: ReadonlyMap<string, string> | null,
): ReviewView[] {
  return reviews.map((review) => ({
    ...review,
    authorName: lookupName(names, review.guestId) ?? UNKNOWN_AUTHOR_NAME,
  }));
}

/** Fecha de una valoración en es-ES y zona Europe/Madrid ("2 dic 2026"). */
export function formatReviewDate(iso: string): string {
  return new Intl.DateTimeFormat("es-ES", {
    timeZone: "Europe/Madrid",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}
