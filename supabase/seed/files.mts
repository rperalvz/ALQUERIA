/**
 * Ubicación de las fotos versionadas del seed (`supabase/seed/photos/`).
 */
import { fileURLToPath } from "node:url";

export const PHOTOS_DIR = fileURLToPath(new URL("./photos/", import.meta.url));

/** Ruta absoluta de una foto local a partir de su nombre de archivo. */
export function photoFilePath(file: string): string {
  return fileURLToPath(new URL(`./photos/${file}`, import.meta.url));
}
