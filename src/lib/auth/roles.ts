/** Roles de la aplicación (columna `public.profiles.role`). */
export const ROLES = ["host", "guest"] as const;

export type Role = (typeof ROLES)[number];

/** Nombre del rol tal y como se muestra al usuario. */
export const ROLE_LABELS: Readonly<Record<Role, string>> = {
  host: "Anfitrión",
  guest: "Inquilino",
};

/** Nombre en plural para los mensajes de acceso ("solo para anfitriones"). */
export const ROLE_PLURAL_LABELS: Readonly<Record<Role, string>> = {
  host: "anfitriones",
  guest: "inquilinos",
};
