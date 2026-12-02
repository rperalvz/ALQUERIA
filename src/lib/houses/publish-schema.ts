import { z } from "zod";

import {
  HOUSE_BEDROOMS_MAX,
  HOUSE_DESCRIPTION_MAX_LENGTH,
  HOUSE_MAX_GUESTS_MAX,
  HOUSE_PRICE_MAX,
  HOUSE_TITLE_MAX_LENGTH,
} from "@/lib/houses/publish-limits";
import { PROVINCES } from "@/lib/houses/provinces";

/**
 * Validación del formulario de publicar casa (D-03, H-02). Los límites están
 * en `publish-limits.ts`; la base de datos vuelve a comprobar H-02 al insertar.
 */

/** Campos de texto del formulario (los que pueden tener un error propio). */
export const PUBLISH_TEXT_FIELDS = [
  "title",
  "description",
  "province",
  "pricePerNight",
  "maxGuests",
  "bedrooms",
] as const;

export type PublishField = (typeof PUBLISH_TEXT_FIELDS)[number];

/** Casillas del formulario: se envían solo si están marcadas. */
export const PUBLISH_CHECKBOX_FIELDS = ["petsAllowed", "hasPool", "hasWifi"] as const;

export type PublishCheckboxField = (typeof PUBLISH_CHECKBOX_FIELDS)[number];

const PRICE_EXAMPLE = "por ejemplo, 85 o 85,50";
const PRICE_RANGE = `El precio por noche debe ser mayor que 0 y como mucho ${HOUSE_PRICE_MAX.toLocaleString("es-ES")} €.`;

const priceField = z
  .string({ error: "Indica el precio por noche." })
  .trim()
  .min(1, { error: "Indica el precio por noche." })
  .regex(/^-?\d+([.,]\d+)?$/, {
    error: `Escribe el precio como un número (${PRICE_EXAMPLE}), sin el símbolo del euro.`,
  })
  .refine((value) => (/[.,](\d+)$/.exec(value)?.[1] ?? "").length <= 2, {
    error: `El precio admite como mucho 2 decimales (${PRICE_EXAMPLE}).`,
  })
  .transform((value) => Number(value.replace(",", ".")))
  .pipe(z.number().gt(0, { error: PRICE_RANGE }).max(HOUSE_PRICE_MAX, { error: PRICE_RANGE }));

function integerField(missing: string, notInteger: string, range: string, max: number) {
  return z
    .string({ error: missing })
    .trim()
    .min(1, { error: missing })
    .regex(/^-?\d+$/, { error: notInteger })
    .transform(Number)
    .pipe(
      z
        .number()
        // .int() también rechaza enteros fuera del rango seguro (1e20).
        .int({ error: range })
        .min(1, { error: range })
        .max(max, { error: range }),
    );
}

/** Una casilla marcada llega como "on" (o "true"); desmarcada, no llega. */
const checkboxField = z
  .union([z.literal("on"), z.literal("true")])
  .optional()
  .catch(undefined)
  .transform((value) => value !== undefined);

export const publishHouseSchema = z.object({
  title: z
    .string({ error: "Escribe el título de la casa." })
    .trim()
    .min(1, { error: "Escribe el título de la casa." })
    .max(HOUSE_TITLE_MAX_LENGTH, {
      error: `El título no puede tener más de ${HOUSE_TITLE_MAX_LENGTH} caracteres.`,
    }),
  description: z
    .string({ error: "La descripción no es válida." })
    .trim()
    .max(HOUSE_DESCRIPTION_MAX_LENGTH, {
      error: `La descripción no puede tener más de ${HOUSE_DESCRIPTION_MAX_LENGTH} caracteres.`,
    })
    .optional()
    .transform((value) => value ?? ""),
  province: z.enum(PROVINCES, { error: "Elige una provincia de la lista." }),
  pricePerNight: priceField,
  maxGuests: integerField(
    "Indica el número máximo de huéspedes.",
    "Escribe el número máximo de huéspedes como un número entero (por ejemplo, 4).",
    `El número máximo de huéspedes debe estar entre 1 y ${HOUSE_MAX_GUESTS_MAX}.`,
    HOUSE_MAX_GUESTS_MAX,
  ),
  bedrooms: integerField(
    "Indica el número de dormitorios.",
    "Escribe el número de dormitorios como un número entero (por ejemplo, 2).",
    `El número de dormitorios debe estar entre 1 y ${HOUSE_BEDROOMS_MAX}.`,
    HOUSE_BEDROOMS_MAX,
  ),
  petsAllowed: checkboxField,
  hasPool: checkboxField,
  hasWifi: checkboxField,
});

export type PublishHouseInput = z.infer<typeof publishHouseSchema>;
