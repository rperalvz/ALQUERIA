import type { Role } from "@/lib/auth/roles";

/**
 * Rutas de autenticación y de los paneles, y decisiones de acceso.
 *
 * Todo son funciones puras: la comprobación real se hace en el servidor
 * (src/components/auth/role-gate.tsx) con el rol leído de `public.profiles`.
 */

export const LOGIN_PATH = "/login";
export const SIGN_UP_PATH = "/registro";
export const HOST_HOME_PATH = "/anfitrion";
export const GUEST_HOME_PATH = "/mis-reservas";

/** Zonas privadas: cada prefijo (y sus subrutas) es solo para un rol. */
const PROTECTED_AREAS: ReadonlyArray<Readonly<{ prefix: string; role: Role }>> = [
  { prefix: HOST_HOME_PATH, role: "host" },
  { prefix: GUEST_HOME_PATH, role: "guest" },
];

/** Páginas a las que no tiene sentido volver después de entrar. */
const AUTH_PATHS: ReadonlyArray<string> = [LOGIN_PATH, SIGN_UP_PATH];

/** Longitud máxima aceptada para una URL de vuelta. */
const MAX_REDIRECT_LENGTH = 2048;

/** Origen ficticio para resolver rutas relativas sin depender del host real. */
const INTERNAL_ORIGIN = "http://internal.invalid";

/** Panel de inicio de cada rol. */
export function homePathForRole(role: Role): string {
  return role === "host" ? HOST_HOME_PATH : GUEST_HOME_PATH;
}

/** Rol exigido por una ruta, o `null` si la ruta es pública. */
export function requiredRoleForPath(pathname: string): Role | null {
  for (const area of PROTECTED_AREAS) {
    if (pathname === area.prefix || pathname.startsWith(`${area.prefix}/`)) {
      return area.role;
    }
  }
  return null;
}

export type AccessDecision = "allow" | "login" | "forbidden";

/**
 * ¿Puede entrar un usuario con `userRole` (o sin sesión, `null`) en una zona
 * que exige `requiredRole` (o pública, `null`)?
 *   - "allow": puede ver el contenido.
 *   - "login": no tiene sesión; hay que mandarlo a iniciar sesión.
 *   - "forbidden": tiene sesión pero con otro rol; nunca ve el contenido.
 */
export function decideAccess(
  userRole: Role | null,
  requiredRole: Role | null,
): AccessDecision {
  if (requiredRole === null) {
    return "allow";
  }
  if (userRole === null) {
    return "login";
  }
  return userRole === requiredRole ? "allow" : "forbidden";
}

function hasControlCharacters(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code < 0x20 || code === 0x7f) {
      return true;
    }
  }
  return false;
}

/**
 * ¿Tiene `value` la forma de una ruta interna? Empieza por una sola "/", sin
 * barras invertidas (los navegadores las tratan como "/") ni caracteres de
 * control.
 */
function looksLikeInternalPath(value: string): boolean {
  return (
    value.length > 0 &&
    value.length <= MAX_REDIRECT_LENGTH &&
    value.startsWith("/") &&
    !value.startsWith("//") &&
    !value.includes("\\") &&
    !hasControlCharacters(value)
  );
}

/**
 * Devuelve `value` si es una ruta interna segura para redirigir después de
 * iniciar sesión, o `null` si no lo es (evita redirecciones abiertas).
 *
 * Solo acepta rutas absolutas del propio sitio ("/algo?x=1#y"). Rechaza URLs
 * con protocolo, rutas de protocolo relativo ("//evil.com"), barras invertidas
 * y caracteres de control. Las reglas se aplican ANTES y DESPUÉS de normalizar
 * la ruta: los segmentos de punto pueden convertir una ruta inocente en una de
 * protocolo relativo ("/.//evil.com" o "/%2e%2e//evil.com" → "//evil.com").
 */
export function safeRedirectPath(value: unknown): string | null {
  if (typeof value !== "string" || !looksLikeInternalPath(value)) {
    return null;
  }

  let url: URL;
  try {
    url = new URL(value, INTERNAL_ORIGIN);
  } catch {
    return null;
  }
  if (url.origin !== INTERNAL_ORIGIN) {
    return null;
  }

  const normalized = `${url.pathname}${url.search}${url.hash}`;
  return looksLikeInternalPath(normalized) ? normalized : null;
}

/** URL de login que, tras entrar, vuelve a `returnTo` (si es segura). */
export function loginPathFor(returnTo: string): string {
  const safe = safeRedirectPath(returnTo);
  if (safe === null || safe === "/") {
    return LOGIN_PATH;
  }
  return `${LOGIN_PATH}?next=${encodeURIComponent(safe)}`;
}

/** URL de registro que, tras crear la cuenta, vuelve a `returnTo` (si es segura). */
export function signUpPathFor(returnTo: string): string {
  const safe = safeRedirectPath(returnTo);
  if (safe === null || safe === "/") {
    return SIGN_UP_PATH;
  }
  return `${SIGN_UP_PATH}?next=${encodeURIComponent(safe)}`;
}

/**
 * Adónde ir después de iniciar sesión o de registrarse: la página pedida (`next`) si es una
 * ruta interna segura que el rol puede ver; si no, el panel del rol.
 */
export function resolvePostLoginPath(next: unknown, role: Role): string {
  const safe = safeRedirectPath(next);
  if (safe === null || safe === "/") {
    return homePathForRole(role);
  }

  const pathname = new URL(safe, INTERNAL_ORIGIN).pathname;
  if (AUTH_PATHS.includes(pathname)) {
    return homePathForRole(role);
  }
  if (decideAccess(role, requiredRoleForPath(pathname)) !== "allow") {
    return homePathForRole(role);
  }
  return safe;
}
