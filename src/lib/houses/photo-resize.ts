import {
  PHOTO_INPUT_MAX_BYTES,
  PHOTO_INPUT_TYPES,
  PHOTO_MAX_BYTES,
  PHOTO_MAX_DIMENSION,
  PHOTO_QUALITIES,
} from "@/lib/houses/photo-limits";

/**
 * Lógica pura de la reducción de la imagen en el navegador (T14). La parte que
 * usa el DOM (canvas, `createImageBitmap`) está en `photo-convert.ts`.
 */

/** Tamaño final de una imagen: el lado mayor no pasa de `max` y no se amplía nunca. */
export function computeScaledSize(
  width: number,
  height: number,
  max: number = PHOTO_MAX_DIMENSION,
): Readonly<{ width: number; height: number }> {
  if (!(width > 0) || !(height > 0)) {
    return { width: 1, height: 1 };
  }
  const longest = Math.max(width, height);
  if (longest <= max) {
    return { width: Math.round(width), height: Math.round(height) };
  }
  const ratio = max / longest;
  return {
    width: Math.max(1, Math.round(width * ratio)),
    height: Math.max(1, Math.round(height * ratio)),
  };
}

export type InputFileProblem = "type" | "empty" | "too-big";

/** ¿Se puede intentar convertir este archivo? `null` si sí. */
export function checkInputFile(
  file: Readonly<{ type: string; size: number }>,
): InputFileProblem | null {
  if (!PHOTO_INPUT_TYPES.includes(file.type)) {
    return "type";
  }
  if (file.size <= 0) {
    return "empty";
  }
  return file.size > PHOTO_INPUT_MAX_BYTES ? "too-big" : null;
}

export type EncodeOutcome<B> =
  | Readonly<{ status: "ok"; blob: B }>
  | Readonly<{ status: "error"; reason: "unsupported" | "too-big" }>;

/**
 * Codifica con la primera calidad y la baja hasta que el resultado cabe en
 * `maxBytes`. `encode` devuelve `null` si el navegador no puede codificar, y un
 * blob de otro tipo si no soporta WebP (cae a PNG): en ambos casos es
 * `unsupported`. Si ni con la calidad más baja cabe, `too-big`.
 */
export async function encodeWithinLimit<B extends Readonly<{ size: number; type: string }>>(
  encode: (quality: number) => Promise<B | null>,
  maxBytes: number = PHOTO_MAX_BYTES,
  qualities: readonly number[] = PHOTO_QUALITIES,
): Promise<EncodeOutcome<B>> {
  for (const quality of qualities) {
    const blob = await encode(quality);
    if (blob === null || blob.type !== "image/webp") {
      return { status: "error", reason: "unsupported" };
    }
    if (blob.size <= maxBytes) {
      return { status: "ok", blob };
    }
  }
  return { status: "error", reason: "too-big" };
}
