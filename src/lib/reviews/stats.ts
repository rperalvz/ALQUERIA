/** Notas posibles de una valoración (V-03). */
export const RATING_VALUES = [1, 2, 3, 4, 5] as const;

export type Rating = (typeof RATING_VALUES)[number];

export type ReviewStats = Readonly<{
  /** Número de valoraciones. */
  count: number;
  /** Media con un decimal, o `null` si no hay valoraciones. */
  average: number | null;
  /** Cuántas valoraciones hay de cada nota (1★–5★). */
  distribution: Readonly<Record<Rating, number>>;
}>;

function isRating(value: number): value is Rating {
  return Number.isInteger(value) && value >= 1 && value <= 5;
}

/**
 * Media y distribución de un conjunto de notas (función pura, reutilizable por
 * la ficha pública y las estadísticas del anfitrión).
 *
 * La media se redondea a un decimal (mitades hacia arriba) con aritmética
 * entera, para evitar errores de coma flotante (p. ej. 4,25 → 4,3).
 *
 * @throws {RangeError} si alguna nota no es un entero entre 1 y 5.
 */
export function computeReviewStats(ratings: readonly number[]): ReviewStats {
  const distribution: Record<Rating, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let sum = 0;

  for (const rating of ratings) {
    if (!isRating(rating)) {
      throw new RangeError(`Nota fuera de rango (1-5): ${rating}`);
    }
    distribution[rating] += 1;
    sum += rating;
  }

  const count = ratings.length;
  if (count === 0) {
    return { count, average: null, distribution };
  }
  // round(sum / count * 10) en enteros: floor((20·sum + count) / (2·count)) / 10.
  const tenths = Math.floor((sum * 20 + count) / (count * 2));
  return { count, average: tenths / 10, distribution };
}

/** Porcentaje (0-100, entero) que supone `count` sobre `total`; 0 si no hay total. */
export function starShare(count: number, total: number): number {
  return total <= 0 ? 0 : Math.round((count / total) * 100);
}

/** Media en formato es-ES con un decimal ("4,5"), o `null` sin valoraciones. */
export function formatAverage(average: number | null): string | null {
  return average === null
    ? null
    : new Intl.NumberFormat("es-ES", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }).format(average);
}
