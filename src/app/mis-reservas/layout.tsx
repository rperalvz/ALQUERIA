import { Suspense, type ReactNode } from "react";

import { RoleGate } from "@/components/auth/role-gate";
import { GUEST_HOME_PATH } from "@/lib/auth/access";

/**
 * Zona del inquilino: solo rol guest. Defensa en profundidad para todas las
 * subrutas; cada página vuelve a comprobarlo con PanelShell/RoleGate.
 */
export default function GuestLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <Suspense fallback={null}>
      <RoleGate role="guest" returnTo={GUEST_HOME_PATH}>
        {() => children}
      </RoleGate>
    </Suspense>
  );
}
