import Link from "next/link";

import { homePathForRole } from "@/lib/auth/access";
import { ROLE_LABELS, ROLE_PLURAL_LABELS, type Role } from "@/lib/auth/roles";

type AccessDeniedProps = Readonly<{
  userRole: Role;
  requiredRole: Role;
}>;

/** Aviso de acceso denegado (403) cuando el usuario tiene otro rol. */
export function AccessDenied({ userRole, requiredRole }: AccessDeniedProps) {
  return (
    <section
      aria-labelledby="access-denied-title"
      className="mx-6 my-10 flex max-w-xl flex-col gap-4 rounded-lg border border-amber-200 bg-amber-50 p-6 sm:mx-auto sm:w-full"
    >
      <p className="text-sm font-semibold text-amber-800">Error 403 · Acceso no permitido</p>
      <h1 id="access-denied-title" className="text-2xl font-bold text-stone-900">
        Esta sección es solo para {ROLE_PLURAL_LABELS[requiredRole]}
      </h1>
      <p className="text-stone-700">
        Has entrado con una cuenta de {ROLE_LABELS[userRole].toLowerCase()}, así que no puedes ver
        esta página.
      </p>
      <Link
        href={homePathForRole(userRole)}
        className="self-start rounded-md bg-emerald-700 px-4 py-2 font-medium text-white hover:bg-emerald-800"
      >
        Ir a mi panel
      </Link>
    </section>
  );
}
