import { describe, expect, it } from "vitest";

import {
  MAX_NIGHTS,
  computeStayPrice,
  countNights,
  formatCents,
  formatGuests,
  formatNights,
  formatStayDate,
  stayTotalCents,
  toCents,
} from "@/lib/bookings/price";

describe("toCents", () => {
  it("convierte euros con hasta 2 decimales a céntimos exactos", () => {
    expect(toCents(100)).toBe(10_000);
    expect(toCents(85.5)).toBe(8550);
    // 85.55 × 100 = 8554.999999999999 en coma flotante.
    expect(toCents(85.55)).toBe(8555);
    expect(toCents(0.1)).toBe(10);
    expect(toCents(99_999_999.99)).toBe(9_999_999_999);
  });

  it("rechaza importes negativos o no finitos", () => {
    expect(() => toCents(-1)).toThrow(RangeError);
    expect(() => toCents(Number.NaN)).toThrow(RangeError);
    expect(() => toCents(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});

describe("countNights", () => {
  it("cuenta noches con salida exclusiva (rango [) de R-01)", () => {
    expect(countNights("2027-01-10", "2027-01-13")).toBe(3);
    expect(countNights("2027-01-10", "2027-01-11")).toBe(1);
  });

  it("cruza meses, años y febrero de años bisiestos y no bisiestos", () => {
    expect(countNights("2027-01-30", "2027-02-02")).toBe(3);
    expect(countNights("2027-12-30", "2028-01-02")).toBe(3);
    expect(countNights("2028-02-27", "2028-03-01")).toBe(3);
    expect(countNights("2027-02-27", "2027-03-01")).toBe(2);
  });

  it("no le afecta el cambio de hora", () => {
    expect(countNights("2027-03-27", "2027-03-29")).toBe(2);
    expect(countNights("2027-10-30", "2027-11-01")).toBe(2);
  });

  it("devuelve null si la salida no es posterior o alguna fecha no es válida", () => {
    expect(countNights("2027-01-10", "2027-01-10")).toBeNull();
    expect(countNights("2027-01-13", "2027-01-10")).toBeNull();
    expect(countNights("2027-02-29", "2027-03-02")).toBeNull();
    expect(countNights("", "2027-03-02")).toBeNull();
    expect(countNights("2027-03-01", "mañana")).toBeNull();
  });
});

describe("stayTotalCents (R-04: noches × precio por noche)", () => {
  it("multiplica en céntimos, sin errores de coma flotante", () => {
    expect(stayTotalCents(3, 100)).toBe(30_000);
    expect(stayTotalCents(3, 85.5)).toBe(25_650);
    // En coma flotante 0.1 × 3 = 0.30000000000000004.
    expect(stayTotalCents(3, 0.1)).toBe(30);
    expect(stayTotalCents(7, 19.99)).toBe(13_993);
  });

  it("con el máximo de noches y el precio máximo cabe en numeric(12, 2)", () => {
    const total = stayTotalCents(MAX_NIGHTS, 99_999_999.99);
    expect(total).toBe(899_999_999_910);
    expect(total).toBeLessThan(10 ** 12); // 10¹⁰ euros = 10¹² céntimos
    expect(Number.isSafeInteger(total)).toBe(true);
  });

  it("rechaza un número de noches no entero o menor que 1", () => {
    expect(() => stayTotalCents(0, 100)).toThrow(RangeError);
    expect(() => stayTotalCents(1.5, 100)).toThrow(RangeError);
  });
});

describe("computeStayPrice", () => {
  it("devuelve el desglose de la estancia", () => {
    expect(computeStayPrice("2027-12-30", "2028-01-02", 85.5)).toEqual({
      nights: 3,
      pricePerNightCents: 8550,
      totalCents: 25_650,
    });
  });

  it("devuelve null si las fechas no forman una estancia", () => {
    expect(computeStayPrice("2027-01-10", "2027-01-10", 100)).toBeNull();
    expect(computeStayPrice("", "", 100)).toBeNull();
  });
});

describe("formato", () => {
  it("formatea importes en céntimos como euros", () => {
    expect(formatCents(25_650)).toMatch(/^256,50\s€$/);
    expect(formatCents(30_000)).toMatch(/^300\s€$/);
  });

  it("formatea noches y huéspedes en singular y plural", () => {
    expect(formatNights(1)).toBe("1 noche");
    expect(formatNights(3)).toBe("3 noches");
    expect(formatGuests(1)).toBe("1 huésped");
    expect(formatGuests(4)).toBe("4 huéspedes");
  });

  it("formatea fechas de calendario sin desplazarlas de día", () => {
    expect(formatStayDate("2027-01-10")).toMatch(/10 ene 2027/);
    expect(formatStayDate("2027-12-31")).toMatch(/31 dic 2027/);
    expect(formatStayDate("no-es-fecha")).toBe("no-es-fecha");
  });
});
