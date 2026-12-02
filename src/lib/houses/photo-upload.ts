import { PHOTO_MESSAGES, photoErrorMessage, type PhotoErrorLike } from "@/lib/houses/photo-errors";
import { MAX_PHOTOS_PER_HOUSE } from "@/lib/houses/photo-limits";
import { buildPhotoPath } from "@/lib/houses/photo-path";
import { remainingPhotoSlots } from "@/lib/houses/photo-position";
import { checkInputFile, type InputFileProblem } from "@/lib/houses/photo-resize";
import type { RegisterPhotoResult } from "@/lib/houses/photo-state";

/**
 * Flujo de subida del navegador (T14), con las dependencias inyectadas para
 * poder testearlo sin DOM ni red. Por cada foto: comprobar → convertir a WebP
 * → subir el objeto a `<houseId>/<uuid>.webp` → registrar la fila (Server
 * Action). Las fotos se procesan una a una.
 */

export type UploadInputFile = Readonly<{ name: string; type: string; size: number }>;

export type ConvertResult<B> =
  | Readonly<{ status: "ok"; blob: B }>
  | Readonly<{ status: "error"; message: string }>;

export type UploadDeps<F extends UploadInputFile, B> = Readonly<{
  /** Reduce la imagen a WebP (≤ 1280 px y ≤ 2 MB). */
  convert: (file: F) => Promise<ConvertResult<B>>;
  /** Sube el objeto con la sesión del usuario (sin `upsert`). */
  upload: (path: string, blob: B) => Promise<Readonly<{ error: PhotoErrorLike | null }>>;
  /** Server Action que registra la fila y, si falla, borra el objeto. */
  register: (input: Readonly<{ houseId: string; path: string }>) => Promise<RegisterPhotoResult>;
  /** uuid nuevo para el nombre del archivo. */
  newId: () => string;
}>;

export type PhotoOutcome =
  | Readonly<{ name: string; status: "ok" }>
  | Readonly<{ name: string; status: "error"; message: string }>;

export type UploadSummary =
  | Readonly<{ status: "rejected"; message: string }>
  | Readonly<{ status: "done"; outcomes: readonly PhotoOutcome[] }>;

const PROBLEM_MESSAGES: Record<InputFileProblem, string> = {
  type: PHOTO_MESSAGES.wrongType,
  empty: PHOTO_MESSAGES.emptyFile,
  "too-big": PHOTO_MESSAGES.inputTooBig,
};

/** Mensaje de la selección entera si no cabe, o `null`. Se comprueba antes de subir nada. */
export function checkSelection(selectedCount: number, existingCount: number): string | null {
  if (selectedCount === 0) {
    return "Elige al menos una foto.";
  }
  const remaining = remainingPhotoSlots(existingCount);
  if (remaining === 0) {
    return PHOTO_MESSAGES.limitReached;
  }
  if (selectedCount > remaining) {
    return `Solo caben ${remaining} ${remaining === 1 ? "foto más" : "fotos más"} en esta casa (el máximo son ${MAX_PHOTOS_PER_HOUSE}). Elige menos fotos.`;
  }
  return null;
}

async function uploadOne<F extends UploadInputFile, B>(
  deps: UploadDeps<F, B>,
  houseId: string,
  file: F,
): Promise<PhotoOutcome> {
  const problem = checkInputFile(file);
  if (problem !== null) {
    return { name: file.name, status: "error", message: PROBLEM_MESSAGES[problem] };
  }

  let converted: ConvertResult<B>;
  try {
    converted = await deps.convert(file);
  } catch {
    return { name: file.name, status: "error", message: PHOTO_MESSAGES.unreadable };
  }
  if (converted.status === "error") {
    return { name: file.name, status: "error", message: converted.message };
  }

  const path = buildPhotoPath(houseId, deps.newId());
  let uploadError: PhotoErrorLike | null;
  try {
    ({ error: uploadError } = await deps.upload(path, converted.blob));
  } catch (error) {
    uploadError = error instanceof Error ? { message: error.message } : { message: "" };
  }
  if (uploadError !== null) {
    return { name: file.name, status: "error", message: photoErrorMessage(uploadError) };
  }

  try {
    const registered = await deps.register({ houseId, path });
    return registered.status === "ok"
      ? { name: file.name, status: "ok" }
      : { name: file.name, status: "error", message: registered.message };
  } catch {
    // La action no respondió (red, despliegue…) y no sabemos si llegó a crear la
    // fila. No se borra el objeto: si la fila existe, quedaría rota. Se pide
    // comprobar la lista (un archivo sin usar es tolerable; una fila rota, no).
    return { name: file.name, status: "error", message: PHOTO_MESSAGES.unconfirmed };
  }
}

/**
 * Sube las fotos elegidas. Si la selección no cabe (máximo 10 por casa),
 * la rechaza entera sin subir nada.
 */
export async function uploadPhotos<F extends UploadInputFile, B>(
  deps: UploadDeps<F, B>,
  params: Readonly<{
    houseId: string;
    files: readonly F[];
    existingCount: number;
    /** Avisa antes de procesar cada foto (`index` desde 1). */
    onProgress?: (index: number, total: number) => void;
  }>,
): Promise<UploadSummary> {
  const rejection = checkSelection(params.files.length, params.existingCount);
  if (rejection !== null) {
    return { status: "rejected", message: rejection };
  }
  const outcomes: PhotoOutcome[] = [];
  for (const [index, file] of params.files.entries()) {
    params.onProgress?.(index + 1, params.files.length);
    outcomes.push(await uploadOne(deps, params.houseId, file));
  }
  return { status: "done", outcomes };
}
