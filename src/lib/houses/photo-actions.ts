"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { HOST_HOME_PATH } from "@/lib/auth/access";
import { getCurrentUser, type CurrentUser } from "@/lib/auth/current-user";
import { PHOTO_MESSAGES } from "@/lib/houses/photo-errors";
import { deletePhoto, registerPhoto } from "@/lib/houses/photo-manage";
import { housePhotosPath, photoDeletedPath } from "@/lib/houses/photo-path";
import type { DeletePhotoState, RegisterPhotoResult } from "@/lib/houses/photo-state";
import { createClient } from "@/lib/supabase/server";

/** Pantallas que muestran las fotos de una casa. Se revalidan tras subir o borrar. */
function revalidateHousePhotos(houseId: string): void {
  revalidatePath(`/casas/${houseId}`);
  revalidatePath("/");
  revalidatePath(HOST_HOME_PATH);
  revalidatePath(housePhotosPath(houseId));
}

async function currentUserOrNull(): Promise<CurrentUser | null | "unavailable"> {
  try {
    return await getCurrentUser();
  } catch {
    return "unavailable";
  }
}

/**
 * Registra en `house_photos` la foto que el navegador acaba de subir a Storage
 * (T14, H-01). Es un endpoint público: valida con zod, comprueba sesión, rol,
 * propiedad de la casa y el máximo de fotos, y borra el objeto si falla (ver
 * `registerPhoto`). Si registra, revalida la ficha, el catálogo y los paneles.
 */
export async function registerPhotoAction(input: unknown): Promise<RegisterPhotoResult> {
  const user = await currentUserOrNull();

  const supabase = await createClient();
  // Si no se puede leer el perfil, registerPhoto rechaza pero borra el objeto ya subido.
  const result =
    user === "unavailable"
      ? await registerPhoto({ supabase, user: null, profileUnavailable: true }, input)
      : await registerPhoto({ supabase, user }, input);
  if (result.status === "ok") {
    revalidateHousePhotos(result.houseId);
  }
  return result;
}

/**
 * Borra una foto (T14, H-01): fila de `house_photos` y objeto de Storage. Si
 * borra, revalida y redirige a la página de fotos con el aviso; si no, devuelve
 * el error. Ignora el estado previo que envía `useActionState`.
 */
export async function deletePhotoAction(
  _previous: DeletePhotoState,
  formData: FormData,
): Promise<DeletePhotoState> {
  const input = { houseId: formData.get("houseId"), photoId: formData.get("photoId") };

  const user = await currentUserOrNull();
  if (user === "unavailable") {
    return { status: "error", message: PHOTO_MESSAGES.profileUnavailable };
  }

  const supabase = await createClient();
  const result = await deletePhoto({ supabase, user }, input);
  if (result.status === "error") {
    return result;
  }

  revalidateHousePhotos(result.houseId);
  redirect(photoDeletedPath(result.houseId, result.orphan));
}
