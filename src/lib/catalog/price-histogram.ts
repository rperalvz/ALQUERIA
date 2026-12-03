import { formatPrice } from "@/lib/catalog/houses";

/** Número de tramos al que aspira el histograma (el real queda entre 1 y 9). */
export const TARGET_BINS = 8;

/** Mantisas de los pasos «bonitos»: 1, 2, 5, 10, 20, 50, 100… (€, siempre enteros). */
const NICE_MANTISSAS = [1, 2, 5] as const;

/** Tramo `[from, to)` (el último incluye `to`) con las casas que caen en él. */
export type PriceBin = Readonly<{ from: number; to: number; count: number }>;

export type PriceHistogram = Readonly<{
  /** Límite inferior de la escala: mínimo real redondeado hacia abajo a un múltiplo de `step`. */
  min: number;
  /** Límite superior de la escala: máximo real redondeado hacia arriba a un múltiplo de `step`. */
  max: number;
  /** Anchura de cada tramo (1, 2, 5, 10, 20, 50… €). */
  step: number;
  bins: readonly PriceBin[];
  /** Casas contadas. */
  total: number;
  /** Mayor `count` de los tramos (> 0): escala de las barras. */
  maxCount: number;
}>;

/** Menor paso «bonito» (1, 2, 5, 10, 20, 50…) que es mayor o igual que `raw`; mínimo 1. */
export function niceStep(raw: number): number {
  let base = 1;
  for (;;) {
    for (const mantissa of NICE_MANTISSAS) {
      if (mantissa * base >= raw) {
        return mantissa * base;
      }
    }
    base *= 10;
  }
}

/**
 * Histograma de precios por noche (función pura, sin NaN ni división por cero).
 *
 * Se calcula con los precios reales que se le pasan:
 *   - la escala va del mínimo real al máximo real, redondeados hacia abajo/arriba
 *     a un paso «bonito» (`niceStep((max - min) / TARGET_BINS)`: 1, 2, 5, 10, 20…);
 *   - tramos de anchura `step` (entre 1 y 9 en total); cada precio cae en
 *     `[from, to)` y el máximo exacto cuenta en el último tramo;
 *   - todos con el mismo precio (rango 0): un único tramo de anchura
 *     `niceStep(precio / TARGET_BINS)` que empieza en ese precio redondeado hacia abajo.
 *
 * Se ignoran los valores no finitos o negativos. Devuelve `null` si no queda
 * ningún precio (sin casas): no hay nada que dibujar.
 */
export function buildPriceHistogram(prices: readonly number[]): PriceHistogram | null {
  const valid = prices.filter((price) => Number.isFinite(price) && price >= 0);
  if (valid.length === 0) {
    return null;
  }

  const lowest = Math.min(...valid);
  const highest = Math.max(...valid);
  const step = niceStep(highest > lowest ? (highest - lowest) / TARGET_BINS : highest / TARGET_BINS);
  const min = Math.floor(lowest / step) * step;
  const max = Math.max(Math.ceil(highest / step) * step, min + step);
  const binCount = Math.round((max - min) / step);

  const counts = new Array<number>(binCount).fill(0);
  for (const price of valid) {
    const index = Math.min(Math.floor((price - min) / step), binCount - 1);
    counts[index] = (counts[index] ?? 0) + 1;
  }

  return {
    min,
    max,
    step,
    bins: counts.map((count, index) => ({
      from: min + index * step,
      to: min + (index + 1) * step,
      count,
    })),
    total: valid.length,
    maxCount: Math.max(...counts),
  };
}

/** Texto de un tramo para la tabla alternativa: «De 50 € a 75 €». */
export function describeBin(bin: PriceBin): string {
  return `De ${formatPrice(bin.from)} a ${formatPrice(bin.to)}`;
}

/**
 * ¿Entra el tramo en el rango seleccionado? `null` = sin límite. Hay solape si
 * el tramo contiene algún precio de `[selectedMin, selectedMax]`: los tramos son
 * `[from, to)`, salvo el último (`isLast`), que incluye `to`.
 */
export function isBinSelected(
  bin: PriceBin,
  isLast: boolean,
  selectedMin: number | null,
  selectedMax: number | null,
): boolean {
  const aboveMin = selectedMin === null || bin.to > selectedMin || (isLast && bin.to === selectedMin);
  const belowMax = selectedMax === null || bin.from <= selectedMax;
  return aboveMin && belowMax;
}
