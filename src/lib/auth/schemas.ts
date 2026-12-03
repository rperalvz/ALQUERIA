import { z } from "zod";

import {
  FULL_NAME_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from "@/lib/auth/limits";
import { ROLES } from "@/lib/auth/roles";

/**
 * Esquemas zod de los formularios de autenticación (D-03).
 *
 * Los límites coinciden con los de la base de datos y de Supabase Auth:
 *   - full_name: 1–100 caracteres sin contar espacios de los extremos
 *     (CHECK profiles_full_name_length).
 *   - role: "host" | "guest" (CHECK profiles_role_valid y trigger
 *     handle_new_user, que rechaza el registro con un error genérico si falta).
 *   - contraseña: Supabase Auth no admite más de 72 caracteres.
 */

const EMAIL_MAX_LENGTH = 254;
const NEXT_MAX_LENGTH = 2048;

const emailField = z
  .string({ error: "Escribe tu email." })
  .trim()
  .toLowerCase()
  .min(1, { error: "Escribe tu email." })
  .max(EMAIL_MAX_LENGTH, { error: "El email es demasiado largo." })
  .pipe(z.email({ error: "Escribe un email válido (por ejemplo, nombre@dominio.com)." }));

/** Longitud en bytes UTF-8 (la que limita Supabase Auth para la contraseña). */
export function utf8Length(value: string): number {
  return new TextEncoder().encode(value).length;
}

export const signInSchema = z.object({
  email: emailField,
  password: z
    .string({ error: "Escribe tu contraseña." })
    .min(1, { error: "Escribe tu contraseña." })
    .max(PASSWORD_MAX_LENGTH, {
      error: `La contraseña no puede tener más de ${PASSWORD_MAX_LENGTH} caracteres.`,
    }),
  // Página a la que volver tras entrar. Aquí solo se acota y, si no es válida,
  // se ignora (no es culpa del usuario); la decisión de si es segura la toma
  // resolvePostLoginPath() (src/lib/auth/access.ts).
  next: z.string().max(NEXT_MAX_LENGTH).optional().catch(undefined),
});

export type SignInInput = z.infer<typeof signInSchema>;

export const signUpSchema = z.object({
  email: emailField,
  password: z
    .string({ error: "Escribe una contraseña." })
    .min(PASSWORD_MIN_LENGTH, {
      error: `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`,
    })
    .max(PASSWORD_MAX_LENGTH, {
      error: `La contraseña no puede tener más de ${PASSWORD_MAX_LENGTH} caracteres.`,
    })
    // Supabase Auth limita a 72 BYTES: las letras con tilde, la ñ y otros
    // símbolos ocupan más de uno. Si ya sobran caracteres, basta el mensaje
    // anterior.
    .refine(
      (value) =>
        value.length > PASSWORD_MAX_LENGTH || utf8Length(value) <= PASSWORD_MAX_LENGTH,
      {
        error:
          "La contraseña es demasiado larga: las tildes, la ñ y algunos símbolos cuentan como más de un carácter. Acórtala.",
      },
    ),
  fullName: z
    .string({ error: "Escribe tu nombre completo." })
    .trim()
    .min(1, { error: "Escribe tu nombre completo." })
    .max(FULL_NAME_MAX_LENGTH, {
      error: `El nombre no puede tener más de ${FULL_NAME_MAX_LENGTH} caracteres.`,
    }),
  role: z.enum(ROLES, { error: "Elige si eres anfitrión o inquilino." }),
  // Igual que en signInSchema: solo se acota; la decisión de si es segura la
  // toma resolvePostLoginPath().
  next: z.string().max(NEXT_MAX_LENGTH).optional().catch(undefined),
});

export type SignUpInput = z.infer<typeof signUpSchema>;

/**
 * Lee de un FormData los campos indicados. Los ausentes quedan `undefined`
 * (zod da el mensaje de "campo obligatorio") y los archivos se dejan tal cual
 * para que zod los rechace por no ser texto.
 */
export function readFormFields<K extends string>(
  formData: FormData,
  keys: readonly K[],
): Partial<Record<K, unknown>> {
  const result: Partial<Record<K, unknown>> = {};
  for (const key of keys) {
    result[key] = formData.get(key) ?? undefined;
  }
  return result;
}
