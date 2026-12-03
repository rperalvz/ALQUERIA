import { z } from "zod";

import { HOST_HOME_PATH } from "@/lib/auth/access";
import {
  CANCELLED_PARAM,
  bookingIdSchema,
  cancelCheckedBooking,
  type CancelBookingDeps,
  type CancelBookingResult,
  type RawCancelForm,
} from "@/lib/bookings/cancel";
import { HOST_CANCEL_MESSAGES, cancelErrorMessage } from "@/lib/bookings/errors";
import { HOUSE_FILTER_PARAM, parseHouseFilter } from "@/lib/bookings/host-bookings";
import { isValidIsoDate } from "@/lib/dates";

/**
 * Lógica de la Server Action de cancelar desde el panel del anfitrión (T10),
 * separada de Next.js para poder testearla con un cliente de Supabase simulado.
 *
 * Orden: id válido (zod, D-03) → sesión y rol host → la reserva es de una de
 * sus casas (C-01) → sigue confirmada y su entrada es posterior a hoy en
 * Madrid (C-02) → `rpc("cancel_booking")`. Nunca se hace un UPDATE directo
 * (C-05).
 *
 * Las comprobaciones previas solo dan un mensaje claro sin tocar la base de
 * datos: `cancel_booking` las vuelve a hacer (con bloqueo de fila) y es quien
 * garantiza C-01..C-04 y guarda `cancelled_by` = anfitrión (C-03).
 */

/**
 * Reserva con el anfitrión de su casa. `!inner` + el filtro por
 * `houses.host_id` hacen que una reserva de una casa ajena no aparezca.
 */
export const HOST_CANCEL_CHECK_SELECT = "id, status, check_in, houses!inner(host_id)";

const hostCancelCheckRowSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["confirmed", "cancelled"]),
  check_in: z.string().refine(isValidIsoDate),
  houses: z.object({ host_id: z.string().min(1) }),
});

function failure(message: string): CancelBookingResult {
  return { status: "error", message };
}

export async function cancelHostBooking(
  { supabase, user, now }: CancelBookingDeps,
  raw: RawCancelForm,
): Promise<CancelBookingResult> {
  const bookingId = bookingIdSchema.safeParse(raw.bookingId);
  if (!bookingId.success) {
    return failure(HOST_CANCEL_MESSAGES.notFound);
  }

  if (user === null) {
    return failure(HOST_CANCEL_MESSAGES.signInRequired);
  }
  if (user.role !== "host") {
    return failure(HOST_CANCEL_MESSAGES.onlyHosts);
  }

  // C-01: solo reservas de sus casas. Una ajena no aparece (filtro + RLS).
  const { data, error } = await supabase
    .from("bookings")
    .select(HOST_CANCEL_CHECK_SELECT)
    .eq("id", bookingId.data)
    .eq("houses.host_id", user.id)
    .maybeSingle();
  if (error) {
    return failure(cancelErrorMessage(error, HOST_CANCEL_MESSAGES));
  }
  if (data === null) {
    return failure(HOST_CANCEL_MESSAGES.notFound);
  }
  const row = hostCancelCheckRowSchema.safeParse(data);
  if (!row.success) {
    return failure(HOST_CANCEL_MESSAGES.generic);
  }
  // Defensa en profundidad: aunque el filtro fallara, nunca una casa ajena.
  if (row.data.houses.host_id !== user.id) {
    return failure(HOST_CANCEL_MESSAGES.notFound);
  }

  return cancelCheckedBooking(supabase, bookingId.data, row.data, now, HOST_CANCEL_MESSAGES);
}

/**
 * URL del panel a la que se vuelve tras cancelar, con el aviso de éxito. Si el
 * anfitrión tenía el panel filtrado por casa (`?casa=<id>`), el filtro se
 * conserva; `houseFilter` viene del cliente, así que solo se acepta un UUID.
 */
export function hostCancelledNoticePath(bookingId: string, houseFilter?: unknown): string {
  const params = new URLSearchParams({ [CANCELLED_PARAM]: bookingId });
  const filter = parseHouseFilter(typeof houseFilter === "string" ? houseFilter : undefined);
  if (filter.kind === "house") {
    params.set(HOUSE_FILTER_PARAM, filter.houseId);
  }
  return `${HOST_HOME_PATH}?${params.toString()}`;
}
