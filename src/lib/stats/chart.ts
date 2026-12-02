/**
 * Geometría de las gráficas de barras (funciones puras, sin dependencias).
 */

/** Altura mínima de una barra con valor > 0, para que no desaparezca. */
export const MIN_VISIBLE_BAR = 2;

/**
 * Alturas de las barras escaladas a `maxHeight` respecto al valor máximo.
 * Sin valores positivos, todas miden 0. Un valor positivo mide al menos
 * `MIN_VISIBLE_BAR` (o `maxHeight` si es menor).
 * @throws {RangeError} si algún valor es negativo o no finito, o `maxHeight` no es positivo.
 */
export function scaleBars(values: readonly number[], maxHeight: number): number[] {
  if (!Number.isFinite(maxHeight) || maxHeight <= 0) {
    throw new RangeError(`Altura máxima no válida: ${maxHeight}`);
  }
  for (const value of values) {
    if (!Number.isFinite(value) || value < 0) {
      throw new RangeError(`Valor no válido para la gráfica: ${value}`);
    }
  }
  const max = Math.max(0, ...values);
  if (max === 0) {
    return values.map(() => 0);
  }
  const minimum = Math.min(MIN_VISIBLE_BAR, maxHeight);
  return values.map((value) =>
    value === 0 ? 0 : Math.max(minimum, (value / max) * maxHeight),
  );
}

/** Índice del primer valor máximo, o `null` si no hay valores positivos. */
export function indexOfMax(values: readonly number[]): number | null {
  let best: number | null = null;
  values.forEach((value, index) => {
    if (value > 0 && (best === null || value > (values[best] ?? 0))) {
      best = index;
    }
  });
  return best;
}
