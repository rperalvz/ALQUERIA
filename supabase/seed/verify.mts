/**
 * Lógica pura de `npm run seed:check`: compara lo que lee el catálogo
 * (clave pública) con los datos del seed.
 */
import { z } from "zod";

import {
  MAX_PHOTO_BYTES,
  MAX_PHOTOS,
  MIN_PHOTOS,
  planHousePhotos,
  type SeedHouse,
} from "./schema.mts";

/** Casa tal como la devuelve `houses.select("id, host_id, house_photos(path, position)")`. */
export const catalogHouseSchema = z.object({
  id: z.string(),
  host_id: z.string(),
  house_photos: z.array(
    z.object({
      path: z.string(),
      position: z.number().int(),
    }),
  ),
});

export const catalogRowsSchema = z.array(catalogHouseSchema);

export type CatalogHouse = z.infer<typeof catalogHouseSchema>;

/**
 * Devuelve la lista de discrepancias (vacía si todo cuadra): faltan casas o
 * sobran, no son del anfitrión de prueba, o sus fotos no son exactamente las
 * del seed (mismas rutas y posiciones, sin duplicados, entre 2 y 4).
 */
export function findCatalogProblems(
  expected: readonly SeedHouse[],
  rows: readonly CatalogHouse[],
  hostId: string,
): string[] {
  const problems: string[] = [];
  const byId = new Map<string, CatalogHouse[]>();
  for (const row of rows) {
    byId.set(row.id, [...(byId.get(row.id) ?? []), row]);
  }

  for (const house of expected) {
    const matches = byId.get(house.id) ?? [];
    if (matches.length === 0) {
      problems.push(`Falta la casa "${house.title}" (${house.id}).`);
      continue;
    }
    if (matches.length > 1) {
      problems.push(`La casa ${house.id} aparece ${matches.length} veces.`);
    }
    const row = matches[0];
    if (row.host_id !== hostId) {
      problems.push(`La casa "${house.title}" no pertenece al anfitrión de prueba.`);
    }

    const photos = row.house_photos;
    if (photos.length < MIN_PHOTOS || photos.length > MAX_PHOTOS) {
      problems.push(
        `La casa "${house.title}" tiene ${photos.length} fotos ` +
          `(se esperan entre ${MIN_PHOTOS} y ${MAX_PHOTOS}).`,
      );
    }
    const actual = photos
      .map((photo) => `${photo.position}:${photo.path}`)
      .sort()
      .join(", ");
    const wanted = planHousePhotos(house)
      .map((plan) => `${plan.row.position}:${plan.row.path}`)
      .sort()
      .join(", ");
    if (actual !== wanted) {
      problems.push(
        `Las fotos de "${house.title}" no coinciden con el seed: [${actual}] ≠ [${wanted}].`,
      );
    }
  }

  const expectedIds = new Set(expected.map((house) => house.id));
  for (const row of rows) {
    if (!expectedIds.has(row.id)) {
      problems.push(`Casa inesperada en la respuesta: ${row.id}.`);
    }
  }

  return problems;
}

/** Respuesta HTTP de una foto pública, reducida a lo que se comprueba. */
export type PhotoResponse = Readonly<{
  status: number;
  contentType: string | null;
  bytes: number;
}>;

/** Problema con la URL pública de una foto, o `null` si es correcta. */
export function findPhotoResponseProblem(
  path: string,
  response: PhotoResponse,
): string | null {
  if (response.status !== 200) {
    return `${path}: HTTP ${response.status} (se esperaba 200).`;
  }
  if (!response.contentType?.startsWith("image/webp")) {
    return `${path}: tipo ${response.contentType ?? "desconocido"} (se esperaba image/webp).`;
  }
  if (response.bytes > MAX_PHOTO_BYTES) {
    return `${path}: ${Math.round(response.bytes / 1024)} KB (máximo ${MAX_PHOTO_BYTES / 1024} KB).`;
  }
  return null;
}

/**
 * Ids de casas del catálogo que no son del seed (publicadas desde la app, por
 * ejemplo). No es un fallo: el seed no borra casas y la app permite publicar,
 * así que `seed:check` solo lo avisa.
 */
export function findForeignHouseIds(
  expected: readonly SeedHouse[],
  catalogIds: readonly string[],
): string[] {
  const expectedIds = new Set(expected.map((house) => house.id));
  return catalogIds.filter((id) => !expectedIds.has(id));
}
