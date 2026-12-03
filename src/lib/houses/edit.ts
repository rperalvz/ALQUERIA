import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { HOST_HOME_PATH } from "@/lib/auth/access";
import { INVALID_FORM_MESSAGE, firstFieldErrors } from "@/lib/auth/form-state";
import type { Role } from "@/lib/auth/roles";
import { EDIT_MESSAGES, editErrorMessage } from "@/lib/houses/publish-errors";
import type { PublishFormState } from "@/lib/houses/publish-form-state";
import { collectValues, type RawPublishForm } from "@/lib/houses/publish";
import {
  PUBLISH_TEXT_FIELDS,
  publishHouseSchema,
  type PublishField,
  type PublishHouseInput,
} from "@/lib/houses/publish-schema";

/**
 * Lógica de la Server Action de editar casa (T15, H-01), separada de Next.js
 * para poder testearla con un cliente de Supabase simulado. Reutiliza el
 * esquema, los límites y la lista de provincias de publicar (T11).
 *
 * Orden: sesión y rol host (mensaje claro) → zod (D-03, id y datos) → UPDATE.
 * El UPDATE solo envía los campos editables (nunca `id`, `host_id` ni
 * `created_at`), filtra por `id` y pide las filas afectadas: la política RLS de
 * UPDATE (H-01: solo el host propietario, y no puede traspasarla) oculta las
 * casas ajenas, así que 0 filas equivale a «no es tuya o no existe» sin
 * distinguir ambos casos. La base de datos vuelve a garantizar H-01 y H-02.
 */

/** Nombre del campo oculto con el id de la casa. */
export const EDIT_HOUSE_ID_FIELD = "houseId";

export type EditUser = Readonly<{ id: string; role: Role }>;

export type EditHouseDeps = Readonly<{
  supabase: SupabaseClient;
  /** Usuario de la petición (rol leído de `public.profiles`), o `null`. */
  user: EditUser | null;
}>;

/** Datos del formulario tal y como llegan (sin validar). */
export type RawEditForm = RawPublishForm & Readonly<{ [EDIT_HOUSE_ID_FIELD]?: unknown }>;

export type EditHouseResult =
  | Readonly<{ status: "success"; houseId: string }>
  | Extract<PublishFormState, { status: "error" }>;

const houseIdSchema = z.guid();
const updatedRowsSchema = z.array(z.object({ id: z.string().min(1) }));

/** Columnas que escribe el UPDATE: lista cerrada, nunca `id`, `host_id` ni `created_at`. */
export type HouseUpdate = Readonly<{
  title: string;
  description: string;
  province: string;
  price_per_night: number;
  max_guests: number;
  bedrooms: number;
  pets_allowed: boolean;
  has_pool: boolean;
  has_wifi: boolean;
}>;

/** Payload del UPDATE a partir de los datos ya validados. */
export function buildHouseUpdate(data: PublishHouseInput): HouseUpdate {
  return {
    title: data.title,
    description: data.description,
    province: data.province,
    price_per_night: data.pricePerNight,
    max_guests: data.maxGuests,
    bedrooms: data.bedrooms,
    pets_allowed: data.petsAllowed,
    has_pool: data.hasPool,
    has_wifi: data.hasWifi,
  };
}

function failure(
  raw: RawEditForm,
  message: string,
  fieldErrors: Partial<Record<PublishField, string>> = {},
): EditHouseResult {
  return { status: "error", message, fieldErrors, values: collectValues(raw) };
}

export async function updateHouse(
  { supabase, user }: EditHouseDeps,
  raw: RawEditForm,
): Promise<EditHouseResult> {
  // H-01 (comprobación previa con mensaje claro; RLS lo vuelve a exigir).
  if (user === null) {
    return failure(raw, EDIT_MESSAGES.signInRequired);
  }
  if (user.role !== "host") {
    return failure(raw, EDIT_MESSAGES.onlyHosts);
  }

  // D-03: el id llega del navegador; solo se valida su formato.
  const houseId = houseIdSchema.safeParse(raw[EDIT_HOUSE_ID_FIELD]);
  if (!houseId.success) {
    return failure(raw, EDIT_MESSAGES.houseNotFound);
  }

  const parsed = publishHouseSchema.safeParse(raw);
  if (!parsed.success) {
    return failure(raw, INVALID_FORM_MESSAGE, firstFieldErrors(parsed.error, PUBLISH_TEXT_FIELDS));
  }

  const { data, error } = await supabase
    .from("houses")
    .update(buildHouseUpdate(parsed.data))
    .eq("id", houseId.data)
    .select("id");

  if (error) {
    const translated = editErrorMessage(error);
    return translated.field === undefined
      ? failure(raw, translated.message)
      : failure(raw, INVALID_FORM_MESSAGE, { [translated.field]: translated.message });
  }

  // La RLS no da error en una casa ajena o inexistente: solo afecta a 0 filas.
  const updated = updatedRowsSchema.safeParse(data);
  if (!updated.success || updated.data.length !== 1) {
    return failure(raw, EDIT_MESSAGES.houseNotFound);
  }
  return { status: "success", houseId: houseId.data };
}

/** Parámetro del panel con la casa recién editada. */
export const EDITED_PARAM = "editada";

/** Página de edición de una casa del anfitrión. */
export function editHousePath(houseId: string): string {
  return `${HOST_HOME_PATH}/casas/${encodeURIComponent(houseId)}/editar`;
}

/** URL a la que se vuelve tras guardar, con el aviso de éxito. */
export function editedNoticePath(houseId: string): string {
  return `${HOST_HOME_PATH}?${EDITED_PARAM}=${encodeURIComponent(houseId)}`;
}

/**
 * Id de la casa recién editada leído de la URL, o `null` si falta o no es un
 * UUID. Solo decide si se muestra el aviso: el panel comprueba además que esa
 * casa es del anfitrión.
 */
export function parseEditedParam(value: string | string[] | undefined): string | null {
  const parsed = houseIdSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
