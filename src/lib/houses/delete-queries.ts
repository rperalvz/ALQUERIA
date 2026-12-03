import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { isValidHouseId } from "@/lib/houses/detail";

/** Casa del anfitrión que se va a eliminar y si tiene reservas (T18, H-03). */
export type DeletableHouse = Readonly<{
  id: string;
  title: string;
  /** Alguna reserva, en cualquier estado (también las canceladas). */
  hasBookings: boolean;
}>;

export type DeletableHouseResult =
  | Readonly<{ status: "ok"; house: DeletableHouse }>
  | Readonly<{ status: "not_found" }>
  | Readonly<{ status: "error" }>;

const houseRowSchema = z.object({ id: z.string().min(1), title: z.string() });

/**
 * Casa del anfitrión (`host_id` = él) y si tiene reservas. Un id que no es un
 * UUID, una casa inexistente o ajena es `not_found` (no se distingue, para no
 * revelar casas de otros); un fallo de la consulta o una fila malformada,
 * `error` (D-07).
 *
 * Las reservas se leen con la sesión del anfitrión: la política RLS de SELECT
 * de `bookings` le deja ver todas las de sus casas, canceladas incluidas. Es una
 * comprobación previa para dar un mensaje claro; la garantía de H-03 es
 * `bookings.house_id ON DELETE RESTRICT` en la base de datos.
 */
export async function fetchDeletableHouse(
  supabase: SupabaseClient,
  hostId: string,
  houseId: string,
): Promise<DeletableHouseResult> {
  if (!isValidHouseId(houseId)) {
    return { status: "not_found" };
  }
  const { data, error } = await supabase
    .from("houses")
    .select("id, title")
    .eq("id", houseId)
    .eq("host_id", hostId)
    .maybeSingle();
  if (error) {
    return { status: "error" };
  }
  if (data === null) {
    return { status: "not_found" };
  }
  const row = houseRowSchema.safeParse(data);
  if (!row.success) {
    return { status: "error" };
  }

  const { data: bookings, error: bookingsError } = await supabase
    .from("bookings")
    .select("id")
    .eq("house_id", row.data.id)
    .limit(1);
  if (bookingsError || !Array.isArray(bookings)) {
    return { status: "error" };
  }
  return {
    status: "ok",
    house: { id: row.data.id, title: row.data.title, hasBookings: bookings.length > 0 },
  };
}
