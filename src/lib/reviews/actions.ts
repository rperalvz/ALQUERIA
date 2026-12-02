"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { GUEST_HOME_PATH } from "@/lib/auth/access";
import { getCurrentUser, type CurrentUser } from "@/lib/auth/current-user";
import { readFormFields } from "@/lib/auth/schemas";
import { collectReviewValues, createReview, reviewedNoticePath } from "@/lib/reviews/create";
import { REVIEW_MESSAGES } from "@/lib/reviews/errors";
import type { ReviewFormState } from "@/lib/reviews/form-state";
import { createClient } from "@/lib/supabase/server";

/**
 * Valorar una estancia terminada (T12, V-01..V-03). Es un endpoint público:
 * comprueba sesión y rol guest en el servidor, valida todo con zod y deja que
 * la base de datos garantice las reglas (ver `createReview`).
 *
 * Si guarda, revalida «Mis reservas», la ficha de la casa (media, número y
 * distribución de valoraciones) y redirige a «Mis reservas» con el aviso de
 * éxito. Si no, devuelve el error y lo escrito.
 * Ignora el estado previo que envía `useActionState`.
 */
export async function submitReview(
  _previous: ReviewFormState,
  formData: FormData,
): Promise<ReviewFormState> {
  const raw = readFormFields(formData, ["bookingId", "rating", "comment"]);

  let user: CurrentUser | null;
  try {
    user = await getCurrentUser();
  } catch {
    return {
      status: "error",
      message: REVIEW_MESSAGES.profileUnavailable,
      fieldErrors: {},
      values: collectReviewValues(raw),
    };
  }

  const supabase = await createClient();
  const result = await createReview({ supabase, user, now: new Date() }, raw);
  if (result.status === "error") {
    return result;
  }

  revalidatePath(GUEST_HOME_PATH);
  // La ficha es dinámica (lee cookies), pero así tampoco queda una copia
  // antigua en la caché del router del navegador.
  revalidatePath(`/casas/${result.houseId}`);
  redirect(reviewedNoticePath(result.bookingId));
}
