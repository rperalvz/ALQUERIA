import { z } from "zod";

import { PHOTO_MESSAGES } from "@/lib/houses/photo-errors";
import { isPhotoPathOfHouse } from "@/lib/houses/photo-path";

/**
 * Entradas validadas de las Server Actions de fotos (D-03). Los datos llegan
 * del navegador: se validan como si los hubiera escrito un atacante.
 */

/** Registrar una foto ya subida: la ruta debe ser exactamente `<houseId>/<uuid>.webp`. */
export const registerPhotoSchema = z
  .object({
    houseId: z.guid(),
    path: z.string().max(200),
  })
  .refine(({ houseId, path }) => isPhotoPathOfHouse(houseId, path), {
    error: PHOTO_MESSAGES.invalidRequest,
    path: ["path"],
  });

export type RegisterPhotoInput = z.infer<typeof registerPhotoSchema>;

/** Borrar una foto: id de la casa y de la fila de `house_photos`. */
export const deletePhotoSchema = z.object({
  houseId: z.guid(),
  photoId: z.guid(),
});

export type DeletePhotoInput = z.infer<typeof deletePhotoSchema>;
