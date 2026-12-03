import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { isValidHouseId } from "@/lib/houses/detail";
import type { PublishFormValues } from "@/lib/houses/publish-form-state";

/** Casa del anfitrión con los campos que edita el formulario (T15). */
export type EditableHouse = Readonly<{
  id: string;
  title: string;
  description: string;
  province: string;
  pricePerNight: number;
  maxGuests: number;
  bedrooms: number;
  petsAllowed: boolean;
  hasPool: boolean;
  hasWifi: boolean;
}>;

export type EditableHouseResult =
  | Readonly<{ status: "ok"; house: EditableHouse }>
  | Readonly<{ status: "not_found" }>
  | Readonly<{ status: "error" }>;

export const EDITABLE_HOUSE_SELECT =
  "id, title, description, province, price_per_night, max_guests, bedrooms, pets_allowed, has_pool, has_wifi";

const rowSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  description: z.string().nullable(),
  province: z.string(),
  price_per_night: z.coerce.number(),
  max_guests: z.number().int(),
  bedrooms: z.number().int(),
  pets_allowed: z.boolean(),
  has_pool: z.boolean(),
  has_wifi: z.boolean(),
});

/** Convierte la fila de Supabase; `null` si no tiene el formato esperado. */
export function parseEditableHouseRow(row: unknown): EditableHouse | null {
  const parsed = rowSchema.safeParse(row);
  if (!parsed.success) {
    return null;
  }
  const r = parsed.data;
  return {
    id: r.id,
    title: r.title,
    description: r.description ?? "",
    province: r.province,
    pricePerNight: r.price_per_night,
    maxGuests: r.max_guests,
    bedrooms: r.bedrooms,
    petsAllowed: r.pets_allowed,
    hasPool: r.has_pool,
    hasWifi: r.has_wifi,
  };
}

/**
 * Precio como lo acepta el formulario (coma decimal, como en los ejemplos):
 * entero sin decimales (`120`) y, si no, con dos (`85,50`).
 */
export function formatPriceInput(price: number): string {
  return Number.isInteger(price) ? String(price) : price.toFixed(2).replace(".", ",");
}

/** Valores con los que se precarga el formulario de editar. */
export function houseToFormValues(house: EditableHouse): PublishFormValues {
  return {
    title: house.title,
    description: house.description,
    province: house.province,
    pricePerNight: formatPriceInput(house.pricePerNight),
    maxGuests: String(house.maxGuests),
    bedrooms: String(house.bedrooms),
    petsAllowed: house.petsAllowed,
    hasPool: house.hasPool,
    hasWifi: house.hasWifi,
  };
}

/**
 * Casa del anfitrión (`host_id` = él) para editarla. Un id que no es un UUID,
 * una casa inexistente o ajena es `not_found` (no se distingue, para no
 * revelar casas de otros); un fallo de la consulta o una fila malformada,
 * `error` (D-07).
 */
export async function fetchEditableHouse(
  supabase: SupabaseClient,
  hostId: string,
  houseId: string,
): Promise<EditableHouseResult> {
  if (!isValidHouseId(houseId)) {
    return { status: "not_found" };
  }
  const { data, error } = await supabase
    .from("houses")
    .select(EDITABLE_HOUSE_SELECT)
    .eq("id", houseId)
    .eq("host_id", hostId)
    .maybeSingle();
  if (error) {
    return { status: "error" };
  }
  if (data === null) {
    return { status: "not_found" };
  }
  const house = parseEditableHouseRow(data);
  return house === null ? { status: "error" } : { status: "ok", house };
}
