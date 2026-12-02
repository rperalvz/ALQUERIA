/**
 * npm run seed:photos -- <carpeta-de-originales>
 *
 * Optimiza las fotos originales (JPEG/PNG/WebP ya descargadas) y las guarda en
 * supabase/seed/photos/<nombre>.webp: como máximo 1280 px por lado (las
 * horizontales quedan a 1280 px de ancho; las verticales, a 1280 px de alto),
 * sin metadatos y por debajo de 200 KB (baja la calidad hasta conseguirlo).
 *
 * No forma parte del seed normal: solo se usa al cambiar las fotos. Nunca
 * descarga nada; los originales se pasan como carpeta local. Los nombres de
 * los originales deben seguir `<slug>-<n>.<ext>` (p. ej. `baztan-0.jpg`).
 */
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import sharp from "sharp";

import { photoFilePath, PHOTOS_DIR } from "./files.mts";
import { MAX_PHOTO_BYTES, SeedError, optimizedPhotoName } from "./schema.mts";

const MAX_SIDE = 1280;
const QUALITIES = [80, 75, 70, 65, 60, 55, 50, 45, 40] as const;

async function optimize(input: string): Promise<{ data: Buffer; quality: number }> {
  for (const quality of QUALITIES) {
    const data = await sharp(input)
      .rotate() // respeta la orientación EXIF antes de quitar los metadatos
      .resize({
        width: MAX_SIDE,
        height: MAX_SIDE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality, effort: 6 })
      .toBuffer();
    if (data.byteLength <= MAX_PHOTO_BYTES) return { data, quality };
  }
  throw new SeedError(`${input}: no baja de ${MAX_PHOTO_BYTES / 1024} KB ni con calidad mínima.`);
}

async function main(): Promise<void> {
  const inputDir = process.argv[2];
  if (!inputDir) {
    throw new SeedError("Uso: npm run seed:photos -- <carpeta-de-originales>");
  }

  const entries = await readdir(inputDir);
  const inputs = entries.filter((entry) => /\.(jpe?g|png|webp)$/i.test(entry));
  if (inputs.length === 0) {
    throw new SeedError(`No hay imágenes JPEG/PNG/WebP en ${inputDir}.`);
  }

  await mkdir(PHOTOS_DIR, { recursive: true });
  for (const entry of inputs.sort()) {
    const output = optimizedPhotoName(entry);
    if (!output) {
      throw new SeedError(`Nombre no válido: ${entry} (usa <slug>-<n>.jpg en minúsculas).`);
    }
    const { data, quality } = await optimize(join(inputDir, entry));
    await writeFile(photoFilePath(output), data);
    console.info(`${output}: ${Math.round(data.byteLength / 1024)} KB (calidad ${quality})`);
  }
}

try {
  await main();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`ERROR en seed:photos: ${message}`);
  process.exitCode = 1;
}
