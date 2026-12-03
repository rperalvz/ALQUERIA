import { formatPrice } from "@/lib/catalog/houses";

/** Texto de un campo de precio → número (admite coma decimal); `null` si está vacío o no es válido. */
export function parsePriceText(text: string): number | null {
  const trimmed = text.trim().replace(",", ".");
  if (trimmed === "") {
    return null;
  }
  const value = Number(trimmed);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

export type ThumbValues = Readonly<{ min: number; max: number }>;

/**
 * Posición de los dos tiradores a partir del texto de los campos numéricos.
 * Un campo vacío (o inválido) significa «sin límite» y deja el tirador en el
 * extremo de la escala; los valores fuera de la escala se acotan a ella y el
 * mínimo nunca supera al máximo (los tiradores no se cruzan).
 */
export function thumbValues(
  minText: string,
  maxText: string,
  scaleMin: number,
  scaleMax: number,
): ThumbValues {
  const clamp = (value: number) => Math.min(Math.max(value, scaleMin), scaleMax);
  const max = clamp(parsePriceText(maxText) ?? scaleMax);
  const min = Math.min(clamp(parsePriceText(minText) ?? scaleMin), max);
  return { min, max };
}

/**
 * Mover un tirador sin cruzar al otro. `side` indica cuál se mueve.
 * @returns el valor acotado al otro tirador.
 */
export function constrainThumb(side: "min" | "max", value: number, thumbs: ThumbValues): number {
  return side === "min" ? Math.min(value, thumbs.max) : Math.max(value, thumbs.min);
}

/**
 * Texto del campo numérico para un tirador. En el extremo de la escala el campo
 * queda vacío («sin límite», no se envía en la URL): como el histograma se
 * calcula sin filtrar por precio, ninguna casa queda fuera de la escala.
 */
export function thumbToFieldText(
  side: "min" | "max",
  value: number,
  scaleMin: number,
  scaleMax: number,
): string {
  if (side === "min" ? value <= scaleMin : value >= scaleMax) {
    return "";
  }
  return String(value);
}

/** Paso del deslizador: 1 € en escalas pequeñas y un décimo del tramo en las grandes. */
export function sliderStep(binStep: number): number {
  return binStep >= 10 ? binStep / 10 : 1;
}

/**
 * `aria-valuetext` de un tirador: «50 €», o «Sin mínimo (25 €)» en el extremo.
 * `fieldValue` es lo escrito en el campo numérico: si queda fuera de la escala
 * (p. ej. un mínimo de la URL por encima del precio más alto), el tirador se
 * acota a la escala pero el texto dice el valor real del campo.
 */
export function thumbValueText(
  side: "min" | "max",
  value: number,
  scaleMin: number,
  scaleMax: number,
  fieldValue: number | null = null,
): string {
  if (fieldValue !== null && (fieldValue < scaleMin || fieldValue > scaleMax)) {
    return formatPrice(fieldValue);
  }
  if (side === "min" && value <= scaleMin) {
    return `Sin mínimo (${formatPrice(value)})`;
  }
  if (side === "max" && value >= scaleMax) {
    return `Sin máximo (${formatPrice(value)})`;
  }
  return formatPrice(value);
}

/** Posición (0–100 %) de un valor dentro de la escala. */
export function percentOfScale(value: number, scaleMin: number, scaleMax: number): number {
  if (scaleMax <= scaleMin) {
    return 0;
  }
  return ((value - scaleMin) / (scaleMax - scaleMin)) * 100;
}
