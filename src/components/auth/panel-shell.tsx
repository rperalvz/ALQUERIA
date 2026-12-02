import { Suspense, type ReactNode } from "react";

import { RoleGate } from "@/components/auth/role-gate";
import type { CurrentUser } from "@/lib/auth/current-user";
import type { Role } from "@/lib/auth/roles";

type PanelShellProps = Readonly<{
  role: Role;
  returnTo: string;
  children: (user: CurrentUser) => ReactNode;
}>;

/** Página privada: comprueba el rol en el servidor dentro de un Suspense. */
export function PanelShell({ role, returnTo, children }: PanelShellProps) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-6 py-10">
      <Suspense fallback={<p className="text-sm text-stone-500">Comprobando tu acceso…</p>}>
        <RoleGate role={role} returnTo={returnTo}>
          {children}
        </RoleGate>
      </Suspense>
    </main>
  );
}
