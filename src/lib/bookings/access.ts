import type { Role } from "@/lib/auth/roles";

/**
 * Quién puede reservar una casa (R-05, R-06). Función pura: la usan la ficha
 * (qué mostrar) y la Server Action (qué rechazar). La base de datos lo vuelve
 * a garantizar con la política RLS de INSERT de `bookings`.
 *
 *   - "anonymous": sin sesión → debe iniciar sesión.
 *   - "host": anfitrión, casa ajena → no puede reservar (R-06).
 *   - "own-house": cualquier rol, casa propia → no puede reservar (R-05).
 *   - "allowed": inquilino y casa ajena.
 */
export type BookingAccess = "anonymous" | "host" | "own-house" | "allowed";

export type BookingUser = Readonly<{ id: string; role: Role }>;

export function decideBookingAccess(user: BookingUser | null, hostId: string): BookingAccess {
  if (user === null) {
    return "anonymous";
  }
  if (user.id === hostId) {
    return "own-house";
  }
  return user.role === "guest" ? "allowed" : "host";
}
