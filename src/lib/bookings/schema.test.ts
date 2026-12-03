import { describe, expect, it } from "vitest";

import { firstFieldErrors } from "@/lib/auth/form-state";
import { BOOKING_FIELDS } from "@/lib/bookings/form-state";
import { MAX_NIGHTS, formatStayDate } from "@/lib/bookings/price";
import { buildBookingSchema, houseIdSchema } from "@/lib/bookings/schema";
import { addDays, todayMadrid } from "@/lib/dates";

// Instante fijo: 23:30 UTC del 9 de enero de 2027 ya es 10 de enero en Madrid.
const NOW = new Date("2027-01-09T23:30:00Z");
const TODAY = todayMadrid(NOW);
const schema = buildBookingSchema({ today: TODAY, maxGuests: 4 });

const valid = { checkIn: "2027-01-15", checkOut: "2027-01-18", guests: "2" };

function errorsOf(input: Record<string, unknown>) {
  const result = schema.safeParse(input);
  if (result.success) {
    throw new Error("se esperaba un error de validación");
  }
  return firstFieldErrors(result.error, BOOKING_FIELDS);
}

describe("buildBookingSchema", () => {
  it("el hoy inyectado es el de Madrid", () => {
    expect(TODAY).toBe("2027-01-10");
  });

  it("acepta una reserva válida y convierte los huéspedes a número", () => {
    expect(schema.parse(valid)).toEqual({ ...valid, guests: 2 });
  });

  it("recorta espacios", () => {
    expect(schema.parse({ checkIn: " 2027-01-15 ", checkOut: "2027-01-18 ", guests: " 2" })).toEqual(
      { ...valid, guests: 2 },
    );
  });

  describe("R-02: fechas", () => {
    it("rechaza fechas que faltan o con formato inválido", () => {
      expect(errorsOf({ ...valid, checkIn: "" }).checkIn).toBe("Elige la fecha de entrada.");
      expect(errorsOf({ ...valid, checkIn: undefined }).checkIn).toBe("Elige la fecha de entrada.");
      expect(errorsOf({ ...valid, checkOut: "" }).checkOut).toBe("Elige la fecha de salida.");
      expect(errorsOf({ ...valid, checkIn: "15/01/2027" }).checkIn).toMatch(/fecha válida/);
      expect(errorsOf({ ...valid, checkOut: "2027-02-30" }).checkOut).toMatch(/fecha válida/);
      expect(errorsOf({ ...valid, checkIn: 20270115 }).checkIn).toBeDefined();
    });

    it("rechaza una salida igual o anterior a la entrada", () => {
      expect(errorsOf({ ...valid, checkOut: valid.checkIn }).checkOut).toBe(
        "La fecha de salida debe ser posterior a la de entrada.",
      );
      expect(errorsOf({ ...valid, checkOut: "2027-01-14" }).checkOut).toBe(
        "La fecha de salida debe ser posterior a la de entrada.",
      );
    });

    it("acepta entrar hoy (según Madrid) y rechaza entrar ayer", () => {
      expect(schema.safeParse({ ...valid, checkIn: "2027-01-10" }).success).toBe(true);
      // En UTC todavía es 9 de enero, pero en Madrid ya es pasado.
      expect(errorsOf({ ...valid, checkIn: "2027-01-09" }).checkIn).toBe(
        "La fecha de entrada no puede ser anterior a hoy.",
      );
    });

    it(`limita la estancia a ${MAX_NIGHTS} noches`, () => {
      expect(
        schema.safeParse({ ...valid, checkOut: addDays(valid.checkIn, MAX_NIGHTS) }).success,
      ).toBe(true);
      expect(errorsOf({ ...valid, checkOut: addDays(valid.checkIn, MAX_NIGHTS + 1) }).checkOut).toMatch(
        new RegExp(`no puede superar ${MAX_NIGHTS} noches`),
      );
    });

    it("el mensaje del tope muestra la fecha límite legible, no en ISO", () => {
      const message = errorsOf({ ...valid, checkOut: addDays(valid.checkIn, MAX_NIGHTS + 1) }).checkOut;
      expect(message).toContain(formatStayDate(addDays(valid.checkIn, MAX_NIGHTS)));
      expect(message).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    });
  });

  describe("R-03: huéspedes entre 1 y max_guests", () => {
    it("acepta los extremos 1 y max_guests", () => {
      expect(schema.safeParse({ ...valid, guests: "1" }).success).toBe(true);
      expect(schema.safeParse({ ...valid, guests: "4" }).success).toBe(true);
    });

    it("rechaza 0 y max_guests + 1", () => {
      const message = "El número de huéspedes debe estar entre 1 y 4 para esta casa.";
      expect(errorsOf({ ...valid, guests: "0" }).guests).toBe(message);
      expect(errorsOf({ ...valid, guests: "5" }).guests).toBe(message);
      expect(errorsOf({ ...valid, guests: "99999999999999999999" }).guests).toBe(message);
    });

    it("rechaza valores no enteros, negativos o vacíos", () => {
      const notInteger = "Escribe el número de huéspedes como un número entero (por ejemplo, 2).";
      expect(errorsOf({ ...valid, guests: "2.5" }).guests).toBe(notInteger);
      expect(errorsOf({ ...valid, guests: "-1" }).guests).toBe(notInteger);
      expect(errorsOf({ ...valid, guests: "dos" }).guests).toBe(notInteger);
      expect(errorsOf({ ...valid, guests: "" }).guests).toBe("Indica el número de huéspedes.");
    });

    it("usa el max_guests de la casa que recibe", () => {
      const small = buildBookingSchema({ today: TODAY, maxGuests: 1 });
      expect(small.safeParse({ ...valid, guests: "1" }).success).toBe(true);
      expect(small.safeParse({ ...valid, guests: "2" }).success).toBe(false);
    });
  });

  it("informa de todos los campos con error a la vez", () => {
    expect(Object.keys(errorsOf({ checkIn: "2027-01-01", checkOut: "x", guests: "0" })).sort()).toEqual([
      "checkIn",
      "checkOut",
      "guests",
    ]);
  });
});

describe("houseIdSchema", () => {
  it("acepta un UUID y rechaza otros valores", () => {
    expect(houseIdSchema.safeParse("f6eb4baa-d138-4540-823c-19956308bd60").success).toBe(true);
    expect(houseIdSchema.safeParse("abc").success).toBe(false);
    expect(houseIdSchema.safeParse(undefined).success).toBe(false);
  });
});
