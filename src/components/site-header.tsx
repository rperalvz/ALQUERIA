import Link from "next/link";
import { Suspense } from "react";

import { LogoutButton } from "@/components/auth/logout-button";
import { LOGIN_PATH, SIGN_UP_PATH, homePathForRole } from "@/lib/auth/access";
import { getCurrentUser, type CurrentUser } from "@/lib/auth/current-user";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { SITE_NAME } from "@/lib/site";

const PANEL_LABELS = {
  host: "Mi panel",
  guest: "Mis reservas",
} as const;

type SessionResult =
  | Readonly<{ status: "ok"; user: CurrentUser | null }>
  | Readonly<{ status: "error" }>;

async function loadSession(): Promise<SessionResult> {
  try {
    return { status: "ok", user: await getCurrentUser() };
  } catch {
    return { status: "error" };
  }
}

/** Parte de la cabecera que depende de la sesión (se transmite en streaming). */
async function UserNav() {
  const session = await loadSession();

  if (session.status === "error") {
    return (
      <p role="alert" className="text-sm text-red-700">
        No se pudo cargar tu sesión. Recarga la página.
      </p>
    );
  }

  const { user } = session;
  if (user === null) {
    return (
      <nav aria-label="Cuenta" className="flex items-center gap-2">
        <Link
          href={LOGIN_PATH}
          className="rounded-md px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-100"
        >
          Entrar
        </Link>
        <Link
          href={SIGN_UP_PATH}
          className="rounded-md bg-emerald-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-800"
        >
          Registrarse
        </Link>
      </nav>
    );
  }

  return (
    <nav aria-label="Cuenta" className="flex flex-wrap items-center justify-end gap-3">
      <span className="text-sm text-stone-600">
        <span className="font-medium text-stone-900">{user.fullName}</span>{" "}
        <span className="text-stone-500">({ROLE_LABELS[user.role]})</span>
      </span>
      <Link
        href={homePathForRole(user.role)}
        className="rounded-md px-3 py-1.5 text-sm font-medium text-emerald-800 hover:bg-emerald-50"
      >
        {PANEL_LABELS[user.role]}
      </Link>
      <LogoutButton />
    </nav>
  );
}

export function SiteHeader() {
  return (
    <header className="border-b border-stone-200 bg-white">
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-6 py-3">
        <Link href="/" className="text-lg font-bold tracking-tight text-emerald-800">
          {SITE_NAME}
        </Link>
        <Suspense fallback={<span className="text-sm text-stone-400">Cargando…</span>}>
          <UserNav />
        </Suspense>
      </div>
    </header>
  );
}
