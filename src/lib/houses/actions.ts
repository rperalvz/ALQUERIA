"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { HOST_HOME_PATH } from "@/lib/auth/access";
import { getCurrentUser, type CurrentUser } from "@/lib/auth/current-user";
import { readFormFields } from "@/lib/auth/schemas";
import { EDIT_HOUSE_ID_FIELD, editedNoticePath, updateHouse } from "@/lib/houses/edit";
import { EDIT_MESSAGES, PUBLISH_MESSAGES } from "@/lib/houses/publish-errors";
import type { PublishFormState } from "@/lib/houses/publish-form-state";
import { collectValues, publishHouse, publishedNoticePath } from "@/lib/houses/publish";
import {
  PUBLISH_CHECKBOX_FIELDS,
  PUBLISH_TEXT_FIELDS,
} from "@/lib/houses/publish-schema";
import { createClient } from "@/lib/supabase/server";

/**
 * Publicar una casa (T11, H-01, H-02). Es un endpoint público: comprueba
 * sesión y rol host en el servidor y valida todo con zod (ver `publishHouse`).
 * El anfitrión de la casa lo pone la base de datos, nunca el cliente.
 *
 * Si publica, revalida el panel y el catálogo y redirige al panel con el aviso
 * de éxito. Si no, devuelve los errores y lo escrito. Ignora el estado previo
 * que envía `useActionState`.
 */
export async function publishHouseAction(
  _previous: PublishFormState,
  formData: FormData,
): Promise<PublishFormState> {
  const raw = readFormFields(formData, [...PUBLISH_TEXT_FIELDS, ...PUBLISH_CHECKBOX_FIELDS]);

  let user: CurrentUser | null;
  try {
    user = await getCurrentUser();
  } catch {
    return {
      status: "error",
      message: PUBLISH_MESSAGES.profileUnavailable,
      fieldErrors: {},
      values: collectValues(raw),
    };
  }

  const supabase = await createClient();
  const result = await publishHouse({ supabase, user }, raw);
  if (result.status === "error") {
    return result;
  }

  revalidatePath(HOST_HOME_PATH);
  revalidatePath("/");
  redirect(publishedNoticePath(result.houseId));
}

/**
 * Editar una casa (T15, H-01). Es un endpoint público: comprueba sesión y rol
 * host en el servidor, valida el id y los datos con zod y actualiza solo los
 * campos del formulario (ver `updateHouse`). La política RLS de UPDATE vuelve a
 * exigir que la casa sea del anfitrión.
 *
 * Si guarda, revalida la ficha, el catálogo y el panel y redirige al panel con
 * el aviso de éxito. Si no, devuelve los errores y lo escrito. Ignora el estado
 * previo que envía `useActionState`.
 */
export async function updateHouseAction(
  _previous: PublishFormState,
  formData: FormData,
): Promise<PublishFormState> {
  const raw = readFormFields(formData, [
    EDIT_HOUSE_ID_FIELD,
    ...PUBLISH_TEXT_FIELDS,
    ...PUBLISH_CHECKBOX_FIELDS,
  ]);

  let user: CurrentUser | null;
  try {
    user = await getCurrentUser();
  } catch {
    return {
      status: "error",
      message: EDIT_MESSAGES.profileUnavailable,
      fieldErrors: {},
      values: collectValues(raw),
    };
  }

  const supabase = await createClient();
  const result = await updateHouse({ supabase, user }, raw);
  if (result.status === "error") {
    return result;
  }

  revalidatePath(`/casas/${result.houseId}`);
  revalidatePath("/");
  revalidatePath(HOST_HOME_PATH);
  redirect(editedNoticePath(result.houseId));
}
