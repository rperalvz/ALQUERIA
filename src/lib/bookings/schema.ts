import { z } from "zod";

import { MAX_NIGHTS, formatStayDate } from "@/lib/bookings/price";
import { addDays, daysBetween, isValidIsoDate } from "@/lib/dates";

/**
 * Validación del formulario de reserva (D-03, R-02, R-03).
 *
 * Las reglas dependen de datos que no vienen del cliente, así que el esquema
 * se construye con ellos:
 *   - `today`: hoy en Europe/Madrid (`todayMadrid()`), igual que el trigger
 *     `bookings_10_check_in_not_past` (R-02).
 *   - `maxGuests`: `houses.max_guests` leído de la base de datos (R-03).
 * La base de datos vuelve a comprobar todo al insertar.
 */

export const houseIdSchema = z.guid({ error: "La casa indicada no existe." });

export type BookingSchemaOptions = Readonly<{
  /** Hoy en Europe/Madrid, `AAAA-MM-DD`. */
  today: string;
  /** Capacidad máxima de la casa (`houses.max_guests`). */
  maxGuests: number;
}>;

function dateField(missing: string) {
  return z
    .string({ error: missing })
    .trim()
    .min(1, { error: missing })
    .refine(isValidIsoDate, { error: "Escribe una fecha válida (AAAA-MM-DD)." });
}

export function buildBookingSchema({ today, maxGuests }: BookingSchemaOptions) {
  const guestsRange = `El número de huéspedes debe estar entre 1 y ${maxGuests} para esta casa.`;

  return z
    .object({
      checkIn: dateField("Elige la fecha de entrada.").refine((value) => value >= today, {
        error: "La fecha de entrada no puede ser anterior a hoy.",
      }),
      checkOut: dateField("Elige la fecha de salida."),
      guests: z
        .string({ error: "Indica el número de huéspedes." })
        .trim()
        .min(1, { error: "Indica el número de huéspedes." })
        .regex(/^\d+$/, { error: "Escribe el número de huéspedes como un número entero (por ejemplo, 2)." })
        .transform(Number)
        .pipe(
          z
            .number()
            // .int() también rechaza enteros fuera del rango seguro (1e20).
            .int({ error: guestsRange })
            .min(1, { error: guestsRange })
            .max(maxGuests, { error: guestsRange }),
        ),
    })
    .superRefine((data, ctx) => {
      // Las fechas inválidas ya tienen su propio error.
      if (!isValidIsoDate(data.checkIn) || !isValidIsoDate(data.checkOut)) {
        return;
      }
      const nights = daysBetween(data.checkIn, data.checkOut);
      if (nights <= 0) {
        ctx.addIssue({
          code: "custom",
          path: ["checkOut"],
          message: "La fecha de salida debe ser posterior a la de entrada.",
        });
      } else if (nights > MAX_NIGHTS) {
        ctx.addIssue({
          code: "custom",
          path: ["checkOut"],
          message: `La estancia no puede superar ${MAX_NIGHTS} noches (salida como muy tarde el ${formatStayDate(addDays(data.checkIn, MAX_NIGHTS))}).`,
        });
      }
    });
}

export type BookingInput = z.infer<ReturnType<typeof buildBookingSchema>>;
