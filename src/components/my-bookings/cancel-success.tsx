"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Aviso de cancelación correcta. Tras cancelar, el botón pulsado desaparece
 * (la reserva cambia de sección), así que el foco se mueve aquí para no
 * perderlo y para que se lea el aviso.
 */
export function CancelSuccess({ children }: Readonly<{ children: ReactNode }>) {
  const ref = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    ref.current?.focus();
  }, []);

  return (
    <p
      ref={ref}
      role="status"
      tabIndex={-1}
      className="rounded-md border border-emerald-200 bg-emerald-50 p-4 text-emerald-900 focus:outline-none"
    >
      {children}
    </p>
  );
}
