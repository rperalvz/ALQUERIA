import { describe, expect, it } from "vitest";

import { BOOKING_MESSAGES, bookingErrorMessage } from "@/lib/bookings/errors";

// Mensajes reales de Postgres para las restricciones y triggers de bookings.
describe("bookingErrorMessage", () => {
  it("23P01 (R-01): fechas ya reservadas", () => {
    expect(
      bookingErrorMessage({
        code: "23P01",
        message: 'conflicting key value violates exclusion constraint "bookings_no_overlap"',
      }),
    ).toEqual({ message: BOOKING_MESSAGES.overlap });
  });

  it("23514 del CHECK de fechas (R-02): error en la salida", () => {
    expect(
      bookingErrorMessage({
        code: "23514",
        message:
          'new row for relation "bookings" violates check constraint "bookings_check_out_after_check_in"',
      }),
    ).toEqual({ field: "checkOut", message: BOOKING_MESSAGES.checkOutAfterCheckIn });
  });

  it("23514 del trigger de fecha pasada (R-02): error en la entrada", () => {
    expect(
      bookingErrorMessage({ code: "23514", message: "La fecha de entrada no puede ser anterior a hoy" }),
    ).toEqual({ field: "checkIn", message: BOOKING_MESSAGES.checkInPast });
  });

  it("23514 del trigger de capacidad (R-03): error en huéspedes con el máximo", () => {
    expect(
      bookingErrorMessage({
        code: "23514",
        message: "El número de huéspedes debe estar entre 1 y 4 para esta casa",
      }),
    ).toEqual({
      field: "guests",
      message: "El número de huéspedes debe estar entre 1 y 4 para esta casa.",
    });
    expect(
      bookingErrorMessage({
        code: "23514",
        message: 'new row for relation "bookings" violates check constraint "bookings_guests_min_1"',
      }),
    ).toEqual({ field: "guests", message: BOOKING_MESSAGES.guestsOutOfRange });
  });

  it("23514 de otra restricción: mensaje general", () => {
    expect(bookingErrorMessage({ code: "23514", message: "otra cosa" })).toEqual({
      message: BOOKING_MESSAGES.invalidStay,
    });
  });

  it("42501 (R-05, R-06): sin permiso", () => {
    expect(
      bookingErrorMessage({
        code: "42501",
        message: 'new row violates row-level security policy for table "bookings"',
      }),
    ).toEqual({ message: BOOKING_MESSAGES.forbidden });
  });

  it("23503: la casa no existe", () => {
    expect(bookingErrorMessage({ code: "23503", message: "La casa no existe" })).toEqual({
      message: BOOKING_MESSAGES.houseNotFound,
    });
  });

  it("JWT caducado: pide volver a iniciar sesión", () => {
    expect(bookingErrorMessage({ code: "PGRST301", message: "JWT expired" })).toEqual({
      message: BOOKING_MESSAGES.sessionExpired,
    });
  });

  it("cualquier otro error (o sin código): mensaje genérico sin detalles internos", () => {
    expect(bookingErrorMessage({ code: "XX000", message: "internal error at foo.c" })).toEqual({
      message: BOOKING_MESSAGES.generic,
    });
    expect(bookingErrorMessage({ message: "TypeError: fetch failed" })).toEqual({
      message: BOOKING_MESSAGES.generic,
    });
    expect(bookingErrorMessage({})).toEqual({ message: BOOKING_MESSAGES.generic });
  });
});
