import { PHOTO_MESSAGES } from "@/lib/houses/photo-errors";
import { PHOTO_MAX_DIMENSION } from "@/lib/houses/photo-limits";
import { computeScaledSize, encodeWithinLimit } from "@/lib/houses/photo-resize";
import type { ConvertResult } from "@/lib/houses/photo-upload";

/**
 * Reduce una imagen en el navegador (T14): la decodifica, la escala a un lado
 * mayor de 1280 px como máximo y la codifica como WebP (calidad ~0,8; si pasa
 * de 2 MB, baja la calidad). Usa el DOM (`createImageBitmap`, canvas), así que
 * solo se puede llamar en el navegador; la lógica de decisión es pura y está
 * en `photo-resize.ts`.
 */
export async function convertToWebp(file: File): Promise<ConvertResult<Blob>> {
  let bitmap: ImageBitmap;
  try {
    // "from-image": respeta la orientación EXIF de las fotos de móvil.
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return { status: "error", message: PHOTO_MESSAGES.unreadable };
  }

  try {
    const { width, height } = computeScaledSize(bitmap.width, bitmap.height, PHOTO_MAX_DIMENSION);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (context === null) {
      return { status: "error", message: PHOTO_MESSAGES.cannotConvert };
    }
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, width, height);

    const outcome = await encodeWithinLimit(
      (quality) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality)),
    );
    if (outcome.status === "ok") {
      return { status: "ok", blob: outcome.blob };
    }
    return {
      status: "error",
      message: outcome.reason === "unsupported" ? PHOTO_MESSAGES.cannotConvert : PHOTO_MESSAGES.cannotCompress,
    };
  } finally {
    bitmap.close();
  }
}
