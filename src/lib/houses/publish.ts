import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { HOST_HOME_PATH } from "@/lib/auth/access";
import { INVALID_FORM_MESSAGE, firstFieldErrors } from "@/lib/auth/form-state";
import type { Role } from "@/lib/auth/roles";
import { PUBLISH_MESSAGES, publishErrorMessage } from "@/lib/houses/publish-errors";
import {
  EMPTY_PUBLISH_VALUES,
  type PublishFormState,
  type PublishFormValues,
} from "@/lib/houses/publish-form-state";
import {
  PUBLISH_CHECKBOX_FIELDS,
  PUBLISH_TEXT_FIELDS,
  publishHouseSchema,
  type PublishCheckboxField,
  type PublishField,
} from "@/lib/houses/publish-schema";

/**
 * Lógica de la Server Action de publicar casa (T11, H-01, H-02), separada de
 * Next.js para poder testearla con un cliente de Supabase simulado.
 *
 * Orden: sesión y rol host (H-01, con mensaje claro) → zod (H-02) → INSERT.
 * El INSERT nunca envía `host_id` (default `auth.uid()`, y la política RLS
 * exige que sea el del usuario) ni `id` ni `created_at`. La base de datos
 * vuelve a garantizar H-01 y H-02; sus errores se traducen con
 * `publishErrorMessage`.
 */

export type PublishUser = Readonly<{ id: string; role: Role }>;

export type PublishHouseDeps = Readonly<{
  supabase: SupabaseClient;
  /** Usuario de la petición (rol leído de `public.profiles`), o `null`. */
  user: PublishUser | null;
}>;

/** Datos del formulario tal y como llegan (sin validar). */
export type RawPublishForm = Readonly<
  Partial<Record<PublishField | PublishCheckboxField, unknown>>
>;

export type PublishHouseResult =
  | Readonly<{ status: "success"; houseId: string }>
  | Extract<PublishFormState, { status: "error" }>;

const createdRowSchema = z.object({ id: z.guid() });

/** Lo escrito por el usuario, para devolverlo al formulario si hay errores. */
export function collectValues(raw: RawPublishForm): PublishFormValues {
  const values: Record<string, string | boolean> = { ...EMPTY_PUBLISH_VALUES };
  for (const field of PUBLISH_TEXT_FIELDS) {
    const value = raw[field];
    values[field] = typeof value === "string" ? value : "";
  }
  for (const field of PUBLISH_CHECKBOX_FIELDS) {
    const value = raw[field];
    values[field] = value === "on" || value === "true";
  }
  return values as PublishFormValues;
}

function failure(
  raw: RawPublishForm,
  message: string,
  fieldErrors: Partial<Record<PublishField, string>> = {},
): PublishHouseResult {
  return { status: "error", message, fieldErrors, values: collectValues(raw) };
}

export async function publishHouse(
  { supabase, user }: PublishHouseDeps,
  raw: RawPublishForm,
): Promise<PublishHouseResult> {
  // H-01 (comprobación previa con mensaje claro; RLS lo vuelve a exigir).
  if (user === null) {
    return failure(raw, PUBLISH_MESSAGES.signInRequired);
  }
  if (user.role !== "host") {
    return failure(raw, PUBLISH_MESSAGES.onlyHosts);
  }

  // H-02
  const parsed = publishHouseSchema.safeParse(raw);
  if (!parsed.success) {
    return failure(raw, INVALID_FORM_MESSAGE, firstFieldErrors(parsed.error, PUBLISH_TEXT_FIELDS));
  }

  const { data, error } = await supabase
    .from("houses")
    .insert({
      title: parsed.data.title,
      description: parsed.data.description,
      province: parsed.data.province,
      price_per_night: parsed.data.pricePerNight,
      max_guests: parsed.data.maxGuests,
      bedrooms: parsed.data.bedrooms,
      pets_allowed: parsed.data.petsAllowed,
      has_pool: parsed.data.hasPool,
      has_wifi: parsed.data.hasWifi,
    })
    .select("id")
    .single();

  if (error) {
    const translated = publishErrorMessage(error);
    return translated.field === undefined
      ? failure(raw, translated.message)
      : failure(raw, INVALID_FORM_MESSAGE, { [translated.field]: translated.message });
  }

  const created = createdRowSchema.safeParse(data);
  if (!created.success) {
    // La casa existe (el INSERT no ha fallado): no se invita a repetirla.
    return failure(raw, PUBLISH_MESSAGES.createdWithoutId);
  }
  return { status: "success", houseId: created.data.id };
}

/** Parámetro del panel con la casa recién publicada. */
export const PUBLISHED_PARAM = "publicada";

/** Ruta del formulario de publicar. */
export const NEW_HOUSE_PATH = `${HOST_HOME_PATH}/casas/nueva`;

/** URL a la que se vuelve tras publicar, con el aviso de éxito. */
export function publishedNoticePath(houseId: string): string {
  return `${HOST_HOME_PATH}?${PUBLISHED_PARAM}=${encodeURIComponent(houseId)}`;
}

/**
 * Id de la casa recién publicada leído de la URL, o `null` si falta o no es un
 * UUID. Solo decide si se muestra el aviso: el panel comprueba además que esa
 * casa es del anfitrión.
 */
export function parsePublishedParam(value: string | string[] | undefined): string | null {
  const parsed = z.guid().safeParse(value);
  return parsed.success ? parsed.data : null;
}
