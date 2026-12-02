/**
 * Traducción de los errores de Supabase Auth a mensajes comprensibles (D-07).
 *
 * Los códigos están en @supabase/auth-js (ErrorCode). Se usa una forma mínima
 * del error para poder testearlo sin depender de las clases de la librería.
 */
export type AuthErrorLike = Readonly<{
  code?: string | undefined;
  status?: number | undefined;
  message?: string | undefined;
}>;

export type AuthOperation = "sign-in" | "sign-up";

export const AUTH_MESSAGES = {
  invalidCredentials: "El email o la contraseña no son correctos.",
  emailNotConfirmed:
    "Tienes que confirmar tu email antes de entrar. Revisa tu bandeja de entrada.",
  emailTaken: "Ya existe una cuenta con ese email. Inicia sesión o usa otro email.",
  weakPassword:
    "La contraseña es demasiado débil. Usa una más larga que combine letras, números y símbolos.",
  invalidEmail: "El email no es válido. Revisa que esté bien escrito.",
  rateLimited: "Demasiados intentos seguidos. Espera unos minutos y vuelve a intentarlo.",
  signUpDisabled: "El registro de cuentas nuevas está desactivado en este momento.",
  network: "No se pudo conectar con el servidor. Comprueba tu conexión e inténtalo de nuevo.",
  signInFailed: "No se pudo iniciar sesión. Inténtalo de nuevo en unos minutos.",
  signUpFailed: "No se pudo crear la cuenta. Revisa los datos e inténtalo de nuevo en unos minutos.",
  signUpWithoutSession:
    "Tu cuenta se ha creado, pero no se ha podido iniciar sesión automáticamente. " +
    "Si te ha llegado un email de confirmación, confírmalo y después entra con tu email y contraseña.",
  profileUnavailable:
    "No se pudo cargar tu perfil. Inténtalo de nuevo en unos minutos.",
  signUpProfileUnavailable:
    "Tu cuenta se ha creado, pero no se pudo cargar tu perfil. Entra con tu email y contraseña en unos minutos.",
  logoutFailed: "No se pudo cerrar la sesión. Inténtalo de nuevo.",
} as const;

const RATE_LIMIT_CODES = new Set([
  "over_request_rate_limit",
  "over_email_send_rate_limit",
  "over_sms_send_rate_limit",
]);

/** Mensaje para el usuario a partir de un error de Supabase Auth. */
export function authErrorMessage(error: AuthErrorLike, operation: AuthOperation): string {
  const code = error.code;
  const message = error.message?.toLowerCase() ?? "";

  if (code !== undefined && RATE_LIMIT_CODES.has(code)) {
    return AUTH_MESSAGES.rateLimited;
  }
  if (error.status === 429) {
    return AUTH_MESSAGES.rateLimited;
  }

  switch (code) {
    case "invalid_credentials":
      return AUTH_MESSAGES.invalidCredentials;
    case "email_not_confirmed":
      return AUTH_MESSAGES.emailNotConfirmed;
    case "user_already_exists":
    case "email_exists":
      return AUTH_MESSAGES.emailTaken;
    case "weak_password":
      return AUTH_MESSAGES.weakPassword;
    case "email_address_invalid":
      return AUTH_MESSAGES.invalidEmail;
    case "signup_disabled":
    case "email_provider_disabled":
      return operation === "sign-up"
        ? AUTH_MESSAGES.signUpDisabled
        : AUTH_MESSAGES.signInFailed;
    default:
      break;
  }

  // Servidores de Auth antiguos no envían `code`: se reconoce por el texto.
  if (operation === "sign-in" && message.includes("invalid login credentials")) {
    return AUTH_MESSAGES.invalidCredentials;
  }
  if (operation === "sign-up" && message.includes("already registered")) {
    return AUTH_MESSAGES.emailTaken;
  }

  // Sin respuesta del servidor (red caída, DNS, timeout): status 0 o ausente.
  if (error.status === undefined || error.status === 0) {
    return AUTH_MESSAGES.network;
  }

  return operation === "sign-in" ? AUTH_MESSAGES.signInFailed : AUTH_MESSAGES.signUpFailed;
}
