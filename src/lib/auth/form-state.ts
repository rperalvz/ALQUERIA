import type { ZodError } from "zod";

/**
 * Estado que devuelve una Server Action de formulario a `useActionState`.
 *
 * `values` devuelve lo que escribió el usuario (nunca la contraseña) para no
 * vaciar el formulario cuando hay errores.
 */
export type FormState<K extends string> = Readonly<{
  message: string | null;
  fieldErrors: Readonly<Partial<Record<K, string>>>;
  values: Readonly<Partial<Record<K, string>>>;
}>;

export type SignInField = "email" | "password";
export type SignUpField = "email" | "password" | "fullName" | "role";

export type SignInFormState = FormState<SignInField>;
export type SignUpFormState = FormState<SignUpField>;

export type LogoutState = Readonly<{ message: string | null }>;

export const INITIAL_SIGN_IN_STATE: SignInFormState = {
  message: null,
  fieldErrors: {},
  values: {},
};

export const INITIAL_SIGN_UP_STATE: SignUpFormState = {
  message: null,
  fieldErrors: {},
  values: {},
};

export const INITIAL_LOGOUT_STATE: LogoutState = { message: null };

export const INVALID_FORM_MESSAGE = "Revisa los campos marcados.";

/** Primer mensaje de error de cada campo de un error de zod. */
export function firstFieldErrors<K extends string>(
  error: ZodError,
  fields: readonly K[],
): Partial<Record<K, string>> {
  const result: Partial<Record<K, string>> = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    const key = fields.find((candidate) => candidate === field);
    if (key !== undefined && result[key] === undefined) {
      result[key] = issue.message;
    }
  }
  return result;
}

/** Copia como texto los campos indicados (solo si son texto). */
export function pickTextValues<K extends string>(
  raw: Readonly<Record<string, unknown>>,
  fields: readonly K[],
): Partial<Record<K, string>> {
  const result: Partial<Record<K, string>> = {};
  for (const field of fields) {
    const value = raw[field];
    if (typeof value === "string") {
      result[field] = value;
    }
  }
  return result;
}
