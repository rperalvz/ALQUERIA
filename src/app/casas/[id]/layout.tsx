import type { ReactNode } from "react";

type HouseLayoutProps = Readonly<{
  children: ReactNode;
}>;

/**
 * Layout mínimo de la ficha. Su único fin es que Next.js monte el `not-found.tsx`
 * de este segmento (404 en castellano con enlace al catálogo) como límite de
 * `notFound()`.
 */
export default function HouseLayout({ children }: HouseLayoutProps) {
  return children;
}
