import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { AccessDenied } from "@/components/auth/access-denied";
import { decideAccess, loginPathFor } from "@/lib/auth/access";
import { getCurrentUser, type CurrentUser } from "@/lib/auth/current-user";
import type { Role } from "@/lib/auth/roles";

type RoleGateProps = Readonly<{
  /** Rol que puede ver el contenido. */
  role: Role;
  /** Ruta a la que volver tras iniciar sesión. */
  returnTo: string;
  /** Contenido protegido; solo se renderiza si el rol coincide. */
  children: (user: CurrentUser) => ReactNode;
}>;

/**
 * Autorización en el servidor de una zona privada:
 *   - sin sesión → redirige a /login?next=<returnTo>;
 *   - con otro rol → aviso 403 (el contenido nunca se renderiza);
 *   - con el rol correcto → renderiza `children(user)`.
 *
 * Lee la sesión: debe ir dentro de un `<Suspense>`. Cada página privada lo usa
 * (además del layout de su zona), porque con la navegación parcial un layout
 * no se vuelve a ejecutar en cada cambio de página.
 */
export async function RoleGate({ role, returnTo, children }: RoleGateProps) {
  const user = await getCurrentUser();
  const decision = decideAccess(user?.role ?? null, role);

  if (decision === "login" || user === null) {
    redirect(loginPathFor(returnTo));
  }
  if (decision === "forbidden") {
    return <AccessDenied userRole={user.role} requiredRole={role} />;
  }
  return children(user);
}
