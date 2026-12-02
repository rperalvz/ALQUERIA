import { describe, expect, it } from "vitest";

import {
  BOOKING_MESSAGES,
  CANCEL_MESSAGES,
  HOST_CANCEL_MESSAGES,
  bookingErrorMessage,
  cancelErrorMessage,
} from "@/lib/bookings/errors";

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

describe("cancelErrorMessage", () => {
  it("28000: sin sesión", () => {
    expect(
      cancelErrorMessage({ code: "28000", message: "Debes iniciar sesión para cancelar una reserva" }),
    ).toBe(CANCEL_MESSAGES.signInRequired);
  });

  it("P0002: la reserva no existe", () => {
    expect(cancelErrorMessage({ code: "P0002", message: "La reserva no existe" })).toBe(
      CANCEL_MESSAGES.notFound,
    );
  });

  it("42501 (C-01): no es su reserva ni su casa", () => {
    expect(
      cancelErrorMessage({ code: "42501", message: "No tienes permiso para cancelar esta reserva" }),
    ).toBe(CANCEL_MESSAGES.forbidden);
  });

  it("55000 (C-02): ya cancelada o ya empezada, cada una con su mensaje", () => {
    expect(cancelErrorMessage({ code: "55000", message: "La reserva ya está cancelada" })).toBe(
      CANCEL_MESSAGES.alreadyCancelled,
    );
    expect(
      cancelErrorMessage({
        code: "55000",
        message: "Solo se pueden cancelar reservas cuya fecha de entrada sea posterior a hoy",
      }),
    ).toBe(CANCEL_MESSAGES.alreadyStarted);
    expect(cancelErrorMessage({ code: "55000", message: "otra cosa" })).toBe(CANCEL_MESSAGES.generic);
  });

  it("JWT caducado o no válido: pide volver a iniciar sesión", () => {
    expect(cancelErrorMessage({ code: "PGRST301", message: "JWT expired" })).toBe(
      CANCEL_MESSAGES.sessionExpired,
    );
    expect(cancelErrorMessage({ code: "PGRST303", message: "JWT invalid" })).toBe(
      CANCEL_MESSAGES.sessionExpired,
    );
  });

  it("cualquier otro error (o sin código): mensaje genérico sin detalles internos", () => {
    expect(cancelErrorMessage({ code: "XX000", message: "internal error at foo.c" })).toBe(
      CANCEL_MESSAGES.generic,
    );
    expect(cancelErrorMessage({})).toBe(CANCEL_MESSAGES.generic);
  });
});

describe("cancelErrorMessage con los textos del anfitrión (T10)", () => {
  it.each([
    ["28000", "Debes iniciar sesión para cancelar una reserva", HOST_CANCEL_MESSAGES.signInRequired],
    ["P0002", "La reserva no existe", HOST_CANCEL_MESSAGES.notFound],
    ["42501", "No tienes permiso para cancelar esta reserva", HOST_CANCEL_MESSAGES.forbidden],
    ["55000", "La reserva ya está cancelada", HOST_CANCEL_MESSAGES.alreadyCancelled],
    [
      "55000",
      "Solo se pueden cancelar reservas cuya fecha de entrada sea posterior a hoy",
      HOST_CANCEL_MESSAGES.alreadyStarted,
    ],
    ["55000", "otra cosa", HOST_CANCEL_MESSAGES.generic],
    ["PGRST301", "JWT expired", HOST_CANCEL_MESSAGES.sessionExpired],
    ["XX000", "boom", HOST_CANCEL_MESSAGES.generic],
  ])("%s %s", (code, message, expected) => {
    expect(cancelErrorMessage({ code, message }, HOST_CANCEL_MESSAGES)).toBe(expected);
  });

  it("los textos del anfitrión hablan de sus casas y de su cuenta de anfitrión", () => {
    expect(HOST_CANCEL_MESSAGES.notFound).toContain("tus casas");
    expect(HOST_CANCEL_MESSAGES.signInRequired).toContain("anfitrión");
    expect(HOST_CANCEL_MESSAGES.onlyHosts).toContain("Solo los anfitriones");
  });
});
