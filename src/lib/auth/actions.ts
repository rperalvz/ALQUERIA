"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { resolvePostLoginPath } from "@/lib/auth/access";
import { AUTH_MESSAGES, authErrorMessage } from "@/lib/auth/errors";
import {
  INVALID_FORM_MESSAGE,
  firstFieldErrors,
  pickTextValues,
  type LogoutState,
  type SignInField,
  type SignInFormState,
  type SignUpField,
  type SignUpFormState,
} from "@/lib/auth/form-state";
import { fetchOwnProfile } from "@/lib/auth/profile";
import { readFormFields, signInSchema, signUpSchema } from "@/lib/auth/schemas";
import { createClient } from "@/lib/supabase/server";

// Las acciones ignoran el estado previo que envía useActionState: viene del
// cliente y no se usa para nada. Toda la entrada se valida con zod (D-03).

const SIGN_IN_FIELDS: readonly SignInField[] = ["email", "password"];
const SIGN_UP_FIELDS: readonly SignUpField[] = ["email", "password", "fullName", "role"];
const SIGN_UP_INPUT_KEYS = [...SIGN_UP_FIELDS, "next"] as const;

/** Iniciar sesión con email y contraseña. */
export async function signIn(
  _previous: SignInFormState,
  formData: FormData,
): Promise<SignInFormState> {
  const raw = readFormFields(formData, ["email", "password", "next"]);
  // Nunca se devuelve la contraseña al navegador.
  const values = pickTextValues(raw, ["email"]);

  const parsed = signInSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      message: INVALID_FORM_MESSAGE,
      fieldErrors: firstFieldErrors(parsed.error, SIGN_IN_FIELDS),
      values,
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error) {
    // El mismo mensaje para email inexistente y contraseña incorrecta.
    return { message: authErrorMessage(error, "sign-in"), fieldErrors: {}, values };
  }

  // El rol se lee de public.profiles (nunca de user_metadata).
  const profile = await fetchOwnProfile(supabase, data.user.id);
  if (profile.status !== "ok") {
    // Sin perfil no sabemos qué puede ver: se deshace el inicio de sesión.
    await supabase.auth.signOut({ scope: "local" });
    return { message: AUTH_MESSAGES.profileUnavailable, fieldErrors: {}, values };
  }

  revalidatePath("/", "layout");
  redirect(resolvePostLoginPath(parsed.data.next, profile.profile.role));
}

/** Crear una cuenta con rol (host o guest) e iniciar sesión. */
export async function signUp(
  _previous: SignUpFormState,
  formData: FormData,
): Promise<SignUpFormState> {
  const raw = readFormFields(formData, SIGN_UP_INPUT_KEYS);
  const values = pickTextValues(raw, ["email", "fullName", "role"]);

  const parsed = signUpSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      message: INVALID_FORM_MESSAGE,
      fieldErrors: firstFieldErrors(parsed.error, SIGN_UP_FIELDS),
      values,
    };
  }

  const supabase = await createClient();
  // role y full_name viajan en user_metadata solo para que el trigger
  // handle_new_user cree el perfil; a partir de ahí el rol se lee de profiles.
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { role: parsed.data.role, full_name: parsed.data.fullName },
    },
  });
  if (error) {
    return { message: authErrorMessage(error, "sign-up"), fieldErrors: {}, values };
  }
  if (!data.session || !data.user) {
    // Con la confirmación de email activada Supabase no devuelve sesión.
    return { message: AUTH_MESSAGES.signUpWithoutSession, fieldErrors: {}, values };
  }

  const profile = await fetchOwnProfile(supabase, data.user.id);
  if (profile.status !== "ok") {
    await supabase.auth.signOut({ scope: "local" });
    return { message: AUTH_MESSAGES.signUpProfileUnavailable, fieldErrors: {}, values };
  }

  revalidatePath("/", "layout");
  // Vuelve a la página desde la que se registró (p. ej. la ficha de una casa)
  // si es una ruta interna segura; si no, al panel del rol.
  redirect(resolvePostLoginPath(parsed.data.next, profile.profile.role));
}

/** Cerrar la sesión en este navegador. No recibe datos. */
export async function signOut(): Promise<LogoutState> {
  const supabase = await createClient();
  // "local": borra la sesión de este navegador antes de revocar el token en
  // el servidor, así que salir no depende de que responda la red.
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) {
    return { message: AUTH_MESSAGES.logoutFailed };
  }

  revalidatePath("/", "layout");
  redirect("/");
}
