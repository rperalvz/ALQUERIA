import { describe, expect, it } from "vitest";

import {
  allocateStayToMonth,
  overlapNights,
  revenueForNights,
  type Stay,
} from "@/lib/stats/allocation";
import { addMonths } from "@/lib/stats/months";

/** Suma de las asignaciones de una estancia a todos los meses entre `from` y `to`. */
function sumOverMonths(stay: Stay, from: string, to: string) {
  let nights = 0;
  let revenueCents = 0;
  for (let month = from; month <= to; month = addMonths(month, 1)) {
    const allocation = allocateStayToMonth(stay, month);
    nights += allocation.nights;
    revenueCents += allocation.revenueCents;
  }
  return { nights, revenueCents };
}

describe("overlapNights", () => {
  it("cuenta las noches comunes de dos rangos [)", () => {
    expect(overlapNights("2027-01-10", "2027-01-13", "2027-01-01", "2027-02-01")).toBe(3);
    expect(overlapNights("2027-01-30", "2027-02-02", "2027-01-01", "2027-02-01")).toBe(2);
    expect(overlapNights("2027-01-30", "2027-02-02", "2027-02-01", "2027-03-01")).toBe(1);
  });

  it("sin solape (también tocando por un extremo) son 0", () => {
    expect(overlapNights("2027-01-10", "2027-01-13", "2027-02-01", "2027-03-01")).toBe(0);
    // Termina el día 1: no ocupa ninguna noche de febrero.
    expect(overlapNights("2027-01-29", "2027-02-01", "2027-02-01", "2027-03-01")).toBe(0);
    // Empieza el día 1 del mes siguiente: no ocupa noches de enero.
    expect(overlapNights("2027-02-01", "2027-02-03", "2027-01-01", "2027-02-01")).toBe(0);
  });
});

describe("revenueForNights", () => {
  it("con un total divisible, cada noche vale lo mismo", () => {
    expect(revenueForNights(30_000, 3, 0, 1)).toBe(10_000);
    expect(revenueForNights(30_000, 3, 1, 3)).toBe(20_000);
    expect(revenueForNights(30_000, 3, 0, 3)).toBe(30_000);
  });

  it("con un total no divisible, el reparto es determinista y suma exactamente el total", () => {
    // 100 céntimos en 3 noches: 33, 33, 34 (el acumulado se redondea hacia abajo).
    expect([0, 1, 2].map((night) => revenueForNights(100, 3, night, night + 1))).toEqual([
      33, 33, 34,
    ]);
    // 200 en 3: 66, 67, 67.
    expect([0, 1, 2].map((night) => revenueForNights(200, 3, night, night + 1))).toEqual([
      66, 67, 67,
    ]);
    expect(revenueForNights(100, 3, 0, 1) + revenueForNights(100, 3, 1, 3)).toBe(100);
  });

  it("cualquier partición en tramos suma exactamente el total", () => {
    for (const total of [1, 7, 99, 100, 12_345, 1_000_001]) {
      for (const nights of [1, 2, 3, 7, 13, 31, 90]) {
        for (let cut = 0; cut <= nights; cut += 1) {
          expect(
            revenueForNights(total, nights, 0, cut) + revenueForNights(total, nights, cut, nights),
          ).toBe(total);
        }
      }
    }
  });

  it("no pierde precisión con el importe máximo de total_price (numeric(12,2))", () => {
    const total = 999_999_999_999; // 9 999 999 999,99 € en céntimos
    expect(revenueForNights(total, 90, 0, 45) + revenueForNights(total, 90, 45, 90)).toBe(total);
    expect(revenueForNights(total, 90, 0, 90)).toBe(total);
  });

  it("rechaza importes, noches o tramos no válidos", () => {
    expect(() => revenueForNights(-1, 3, 0, 1)).toThrow(RangeError);
    expect(() => revenueForNights(1.5, 3, 0, 1)).toThrow(RangeError);
    expect(() => revenueForNights(100, 0, 0, 0)).toThrow(RangeError);
    expect(() => revenueForNights(100, 3, -1, 1)).toThrow(RangeError);
    expect(() => revenueForNights(100, 3, 2, 1)).toThrow(RangeError);
    expect(() => revenueForNights(100, 3, 0, 4)).toThrow(RangeError);
  });
});

describe("allocateStayToMonth", () => {
  it("estancia dentro del mes: todas sus noches y todo su importe", () => {
    const stay = { checkIn: "2027-01-10", checkOut: "2027-01-13", totalCents: 30_000 };
    expect(allocateStayToMonth(stay, "2027-01")).toEqual({ nights: 3, revenueCents: 30_000 });
    expect(allocateStayToMonth(stay, "2027-02")).toEqual({ nights: 0, revenueCents: 0 });
    expect(allocateStayToMonth(stay, "2026-12")).toEqual({ nights: 0, revenueCents: 0 });
  });

  it("empieza el último día del mes: 1 noche en ese mes y el resto en el siguiente", () => {
    const stay = { checkIn: "2027-01-31", checkOut: "2027-02-03", totalCents: 30_000 };
    expect(allocateStayToMonth(stay, "2027-01")).toEqual({ nights: 1, revenueCents: 10_000 });
    expect(allocateStayToMonth(stay, "2027-02")).toEqual({ nights: 2, revenueCents: 20_000 });
  });

  it("termina el día 1: no cuenta en ese mes ([) )", () => {
    const stay = { checkIn: "2027-01-28", checkOut: "2027-02-01", totalCents: 40_000 };
    expect(allocateStayToMonth(stay, "2027-01")).toEqual({ nights: 4, revenueCents: 40_000 });
    expect(allocateStayToMonth(stay, "2027-02")).toEqual({ nights: 0, revenueCents: 0 });
  });

  it("cruza el año (dic → ene)", () => {
    const stay = { checkIn: "2026-12-30", checkOut: "2027-01-02", totalCents: 30_000 };
    expect(allocateStayToMonth(stay, "2026-12")).toEqual({ nights: 2, revenueCents: 20_000 });
    expect(allocateStayToMonth(stay, "2027-01")).toEqual({ nights: 1, revenueCents: 10_000 });
  });

  it("febrero bisiesto: el 29 es una noche de febrero", () => {
    // Noches del 28, del 29 y del 1 de marzo.
    const stay = { checkIn: "2028-02-28", checkOut: "2028-03-02", totalCents: 30_000 };
    expect(allocateStayToMonth(stay, "2028-02")).toEqual({ nights: 2, revenueCents: 20_000 });
    expect(allocateStayToMonth(stay, "2028-03")).toEqual({ nights: 1, revenueCents: 10_000 });
    // Año no bisiesto: el 28 es la única noche de febrero.
    const common = { checkIn: "2027-02-28", checkOut: "2027-03-02", totalCents: 20_000 };
    expect(allocateStayToMonth(common, "2027-02")).toEqual({ nights: 1, revenueCents: 10_000 });
  });

  it("cruza tres meses y la suma de todos ellos es exactamente total_price (no divisible)", () => {
    // 35 noches, 1000,01 € (100 001 céntimos): no es divisible entre 35.
    const stay = { checkIn: "2027-01-20", checkOut: "2027-02-24", totalCents: 100_001 };
    const jan = allocateStayToMonth(stay, "2027-01");
    const feb = allocateStayToMonth(stay, "2027-02");
    expect(jan.nights).toBe(12);
    expect(feb.nights).toBe(23);
    expect(jan.revenueCents + feb.revenueCents).toBe(100_001);
    // floor(100001·12/35) = 34286.
    expect(jan.revenueCents).toBe(34_286);
    expect(sumOverMonths(stay, "2026-12", "2027-03")).toEqual({ nights: 35, revenueCents: 100_001 });
  });

  it("la suma por meses da exactamente el total en muchas estancias que cruzan meses", () => {
    const totals = [1, 9_999, 10_001, 33_333, 77_777];
    for (const checkIn of ["2027-01-31", "2027-02-27", "2028-02-27", "2026-12-15"]) {
      for (const nights of [1, 2, 5, 29, 45, 90]) {
        const checkOut = new Date(Date.parse(`${checkIn}T00:00:00Z`) + nights * 86_400_000)
          .toISOString()
          .slice(0, 10);
        for (const totalCents of totals) {
          const stay = { checkIn, checkOut, totalCents };
          expect(sumOverMonths(stay, "2026-11", "2028-06")).toEqual({
            nights,
            revenueCents: totalCents,
          });
        }
      }
    }
  });

  it("rechaza estancias sin noches o con importes no válidos", () => {
    expect(() =>
      allocateStayToMonth({ checkIn: "2027-01-10", checkOut: "2027-01-10", totalCents: 0 }, "2027-01"),
    ).toThrow(RangeError);
    expect(() =>
      allocateStayToMonth({ checkIn: "2027-01-10", checkOut: "2027-01-12", totalCents: -5 }, "2027-03"),
    ).toThrow(RangeError);
  });
});
