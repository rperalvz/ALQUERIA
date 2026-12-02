import { z } from "zod";

import { RATING_VALUES, type Rating } from "@/lib/reviews/stats";

/**
 * Validación del formulario de valorar una estancia (T12, D-03, V-03).
 *
 * La base de datos lo vuelve a garantizar al insertar: CHECK
 * `reviews_rating_range` (1–5) y `reviews_comment_length`
 * (`char_length(comment) <= 1000`).
 */

/** Longitud máxima del comentario (V-03), en caracteres como los cuenta Postgres. */
export const REVIEW_COMMENT_MAX_LENGTH = 1000;

export const REVIEW_FIELD_MESSAGES = {
  ratingRequired: "Elige una nota de 1 a 5 estrellas.",
  ratingInvalid: "La nota debe ser un número entero de 1 a 5 estrellas.",
  commentTooLong: `El comentario no puede superar ${REVIEW_COMMENT_MAX_LENGTH} caracteres.`,
  commentInvalid: "El comentario no es válido.",
} as const;

export const reviewBookingIdSchema = z.guid();

/**
 * Caracteres de un texto como los cuenta `char_length` de Postgres (puntos de
 * código), no unidades UTF-16 (`.length` cuenta 2 por cada emoji).
 */
export function countCharacters(value: string): number {
  return [...value].length;
}

/**
 * Comentario normalizado: saltos de línea `\r\n` (los que envía un textarea)
 * como `\n`, y sin espacios al principio ni al final. Así la longitud que se
 * comprueba es la misma que guarda la base de datos.
 */
export function normalizeComment(value: string): string {
  return value.replace(/\r\n?/g, "\n").trim();
}

function isRating(value: number): value is Rating {
  return (RATING_VALUES as readonly number[]).includes(value);
}

export const reviewFormSchema = z.object({
  rating: z
    .string({ error: REVIEW_FIELD_MESSAGES.ratingRequired })
    .trim()
    .min(1, { error: REVIEW_FIELD_MESSAGES.ratingRequired })
    .regex(/^\d$/, { error: REVIEW_FIELD_MESSAGES.ratingInvalid })
    .transform(Number)
    .refine(isRating, { error: REVIEW_FIELD_MESSAGES.ratingInvalid })
    .transform((value) => value as Rating),
  // Opcional: un campo ausente (FormData sin `comment`) es un comentario vacío.
  comment: z
    .string({ error: REVIEW_FIELD_MESSAGES.commentInvalid })
    .optional()
    .transform((value) => normalizeComment(value ?? ""))
    .refine((value) => countCharacters(value) <= REVIEW_COMMENT_MAX_LENGTH, {
      error: REVIEW_FIELD_MESSAGES.commentTooLong,
    }),
});

export type ReviewInput = z.infer<typeof reviewFormSchema>;

export type ReviewField = "rating" | "comment";

export const REVIEW_FIELDS: readonly ReviewField[] = ["rating", "comment"];
