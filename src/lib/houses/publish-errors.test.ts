import { describe, expect, it } from "vitest";

import { PUBLISH_MESSAGES, publishErrorMessage } from "@/lib/houses/publish-errors";

describe("publishErrorMessage", () => {
  it("42501 (RLS, H-01): sin permiso", () => {
    expect(publishErrorMessage({ code: "42501", message: "new row violates row-level security" })).toEqual({
      message: PUBLISH_MESSAGES.forbidden,
    });
  });

  it.each([
    ["houses_price_per_night_positive", "pricePerNight", PUBLISH_MESSAGES.priceInvalid],
    ["houses_max_guests_min_1", "maxGuests", PUBLISH_MESSAGES.guestsInvalid],
    ["houses_bedrooms_min_1", "bedrooms", PUBLISH_MESSAGES.bedroomsInvalid],
    ["houses_title_not_blank", "title", PUBLISH_MESSAGES.titleInvalid],
    ["houses_province_not_blank", "province", PUBLISH_MESSAGES.provinceInvalid],
  ] as const)("23514 de %s se atribuye al campo %s", (constraint, field, message) => {
    expect(
      publishErrorMessage({
        code: "23514",
        message: `new row for relation "houses" violates check constraint "${constraint}"`,
      }),
    ).toEqual({ field, message });
  });

  it("23514 desconocido: mensaje general sin campo", () => {
    expect(publishErrorMessage({ code: "23514", message: "otra restricción" })).toEqual({
      message: PUBLISH_MESSAGES.invalidHouse,
    });
  });

  it("22003 (desbordamiento de numeric): precio demasiado alto", () => {
    expect(publishErrorMessage({ code: "22003", message: "numeric field overflow" })).toEqual({
      field: "pricePerNight",
      message: PUBLISH_MESSAGES.priceTooHigh,
    });
  });

  it.each(["PGRST301", "PGRST303"])("%s: sesión caducada", (code) => {
    expect(publishErrorMessage({ code, message: "JWT expired" })).toEqual({
      message: PUBLISH_MESSAGES.sessionExpired,
    });
  });

  it("cualquier otro error: mensaje genérico, sin filtrar el texto de la base de datos", () => {
    const result = publishErrorMessage({ code: "XX000", message: "detalle interno secreto" });
    expect(result).toEqual({ message: PUBLISH_MESSAGES.generic });
    expect(publishErrorMessage({})).toEqual({ message: PUBLISH_MESSAGES.generic });
  });
});
