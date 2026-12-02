import { describe, expect, it } from "vitest";

import { firstFieldErrors } from "@/lib/auth/form-state";
import {
  HOUSE_BEDROOMS_MAX,
  HOUSE_DESCRIPTION_MAX_LENGTH,
  HOUSE_MAX_GUESTS_MAX,
  HOUSE_PRICE_MAX,
  HOUSE_TITLE_MAX_LENGTH,
} from "@/lib/houses/publish-limits";
import { PUBLISH_TEXT_FIELDS, publishHouseSchema } from "@/lib/houses/publish-schema";

const valid = {
  title: "Casa del Olivo",
  description: "Una casa tranquila.",
  province: "Teruel",
  pricePerNight: "85,50",
  maxGuests: "4",
  bedrooms: "2",
  petsAllowed: "on",
};

function errorsOf(overrides: Record<string, unknown>) {
  const result = publishHouseSchema.safeParse({ ...valid, ...overrides });
  return result.success ? null : firstFieldErrors(result.error, PUBLISH_TEXT_FIELDS);
}

describe("publishHouseSchema", () => {
  it("acepta un formulario válido y lo convierte a números y booleanos", () => {
    expect(publishHouseSchema.parse(valid)).toEqual({
      title: "Casa del Olivo",
      description: "Una casa tranquila.",
      province: "Teruel",
      pricePerNight: 85.5,
      maxGuests: 4,
      bedrooms: 2,
      petsAllowed: true,
      hasPool: false,
      hasWifi: false,
    });
  });

  describe("título", () => {
    it("recorta los espacios de los extremos", () => {
      expect(publishHouseSchema.parse({ ...valid, title: "  Casa  " }).title).toBe("Casa");
    });

    it.each([["vacío", ""], ["en blanco", "   "], ["ausente", undefined]])(
      "%s se rechaza",
      (_name, title) => {
        expect(errorsOf({ title })?.title).toBe("Escribe el título de la casa.");
      },
    );

    it("no puede superar el máximo", () => {
      expect(errorsOf({ title: "a".repeat(HOUSE_TITLE_MAX_LENGTH) })).toBeNull();
      expect(errorsOf({ title: "a".repeat(HOUSE_TITLE_MAX_LENGTH + 1) })?.title).toMatch(/más de 100/);
    });
  });

  describe("descripción", () => {
    it("puede estar vacía o ausente (queda como texto vacío)", () => {
      expect(publishHouseSchema.parse({ ...valid, description: "" }).description).toBe("");
      expect(publishHouseSchema.parse({ ...valid, description: undefined }).description).toBe("");
    });

    it("no puede superar el máximo", () => {
      expect(errorsOf({ description: "a".repeat(HOUSE_DESCRIPTION_MAX_LENGTH) })).toBeNull();
      expect(errorsOf({ description: "a".repeat(HOUSE_DESCRIPTION_MAX_LENGTH + 1) })?.description).toMatch(
        /más de 2000/,
      );
    });
  });

  describe("provincia", () => {
    it("acepta las de la lista", () => {
      expect(errorsOf({ province: "Ceuta" })).toBeNull();
    });

    it.each(["", "Atlantida", "teruel", " Teruel", "Gerona", undefined])(
      "rechaza %j (fuera de la lista)",
      (province) => {
        expect(errorsOf({ province })?.province).toBe("Elige una provincia de la lista.");
      },
    );
  });

  describe("precio por noche (H-02)", () => {
    it.each([
      ["85", 85],
      ["85.5", 85.5],
      ["85,50", 85.5],
      ["0,01", 0.01],
      [" 120 ", 120],
      [String(HOUSE_PRICE_MAX), HOUSE_PRICE_MAX],
    ])("acepta %j", (input, expected) => {
      expect(publishHouseSchema.parse({ ...valid, pricePerNight: input }).pricePerNight).toBe(expected);
    });

    it.each(["0", "0,00", "-5", "-0,5"])("rechaza %j: debe ser mayor que 0", (input) => {
      expect(errorsOf({ pricePerNight: input })?.pricePerNight).toMatch(/mayor que 0/);
    });

    it.each(["85,123", "85.001", "1,999"])("rechaza %j: más de 2 decimales", (input) => {
      expect(errorsOf({ pricePerNight: input })?.pricePerNight).toMatch(/2 decimales/);
    });

    it("rechaza lo que supera el tope", () => {
      expect(errorsOf({ pricePerNight: "10000,01" })?.pricePerNight).toMatch(/como mucho 10\.000/);
      expect(errorsOf({ pricePerNight: "99999999999999999999" })?.pricePerNight).toMatch(/mayor que 0/);
    });

    it.each(["abc", "12€", "1e3", "NaN", "Infinity", "1,2,3", "--5", "0x10", ","])(
      "rechaza %j: no es un número",
      (input) => {
        expect(errorsOf({ pricePerNight: input })?.pricePerNight).toMatch(/como un número/);
      },
    );

    it.each(["", "  ", undefined])("rechaza %j: obligatorio", (input) => {
      expect(errorsOf({ pricePerNight: input })?.pricePerNight).toBe("Indica el precio por noche.");
    });
  });

  describe.each([
    ["maxGuests", HOUSE_MAX_GUESTS_MAX, /entre 1 y 50/, /número máximo de huéspedes/],
    ["bedrooms", HOUSE_BEDROOMS_MAX, /entre 1 y 30/, /número de dormitorios/],
  ] as const)("%s (H-02)", (field, max, rangeMessage, missingMessage) => {
    it("acepta de 1 al tope", () => {
      expect(publishHouseSchema.parse({ ...valid, [field]: "1" })[field]).toBe(1);
      expect(publishHouseSchema.parse({ ...valid, [field]: String(max) })[field]).toBe(max);
    });

    it.each(["0", "-1", String(max + 1), "100000000000000000000"])("rechaza %j", (input) => {
      expect(errorsOf({ [field]: input })?.[field]).toMatch(rangeMessage);
    });

    it.each(["2.5", "2,5", "abc", "1e2", "2 personas"])("rechaza %j: no es un entero", (input) => {
      expect(errorsOf({ [field]: input })?.[field]).toMatch(/número entero/);
    });

    it.each(["", undefined])("rechaza %j: obligatorio", (input) => {
      expect(errorsOf({ [field]: input })?.[field]).toMatch(missingMessage);
    });
  });

  describe("casillas", () => {
    it("marcadas llegan como on/true; ausentes o con otro valor, falso", () => {
      const parsed = publishHouseSchema.parse({
        ...valid,
        petsAllowed: "on",
        hasPool: "true",
        hasWifi: undefined,
      });
      expect(parsed).toMatchObject({ petsAllowed: true, hasPool: true, hasWifi: false });

      const junk = publishHouseSchema.parse({ ...valid, petsAllowed: "yes", hasPool: 1, hasWifi: "" });
      expect(junk).toMatchObject({ petsAllowed: false, hasPool: false, hasWifi: false });
    });
  });

  it("ignora los campos desconocidos (host_id no pasa)", () => {
    const parsed = publishHouseSchema.parse({ ...valid, host_id: "x", id: "y" });
    expect(parsed).not.toHaveProperty("host_id");
    expect(parsed).not.toHaveProperty("id");
  });

  it("informa del primer error de cada campo a la vez", () => {
    const errors = errorsOf({ title: "", province: "x", pricePerNight: "0", maxGuests: "0", bedrooms: "0" });
    expect(Object.keys(errors ?? {}).sort()).toEqual(
      ["bedrooms", "maxGuests", "pricePerNight", "province", "title"].sort(),
    );
  });
});
