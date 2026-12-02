import { Suspense, type ReactNode } from "react";

import { RoleGate } from "@/components/auth/role-gate";
import { HOST_HOME_PATH } from "@/lib/auth/access";

/**
 * Zona del anfitrión: solo rol host. Defensa en profundidad para todas las
 * subrutas; cada página vuelve a comprobarlo con PanelShell/RoleGate.
 */
export default function HostLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <Suspense fallback={null}>
      <RoleGate role="host" returnTo={HOST_HOME_PATH}>
        {() => children}
      </RoleGate>
    </Suspense>
  );
}
