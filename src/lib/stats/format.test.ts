import { describe, expect, it } from "vitest";

import {
  NO_VALUE,
  formatCount,
  formatEuroCents,
  formatMonthLong,
  formatMonthShort,
  formatPercent,
  formatRating,
} from "@/lib/stats/format";

/** Intl usa espacios de no separación: se normalizan para comparar. */
const plain = (text: string) => text.replace(/\s/g, " ");

describe("formatEuroCents", () => {
  it("céntimos enteros como euros es-ES con dos decimales", () => {
    expect(plain(formatEuroCents(0))).toBe("0,00 €");
    expect(plain(formatEuroCents(34))).toBe("0,34 €");
    expect(plain(formatEuroCents(123_450))).toBe("1234,50 €");
    expect(plain(formatEuroCents(1_234_567))).toBe("12.345,67 €");
  });
});

describe("formatPercent", () => {
  it("proporción como porcentaje es-ES con hasta un decimal", () => {
    expect(plain(formatPercent(0))).toBe("0 %");
    expect(plain(formatPercent(0.4))).toBe("40 %");
    expect(plain(formatPercent(2 / 3))).toBe("66,7 %");
    expect(plain(formatPercent(1))).toBe("100 %");
  });

  it("sin dato es «—», nunca 0 % ni NaN", () => {
    expect(formatPercent(null)).toBe(NO_VALUE);
    expect(NO_VALUE).toBe("—");
  });
});

describe("formatCount", () => {
  it("separador de miles es-ES", () => {
    expect(formatCount(7)).toBe("7");
    expect(formatCount(12_345)).toBe("12.345");
  });
});

describe("meses en es-ES", () => {
  it("nombre largo con mayúscula inicial y abreviatura sin punto", () => {
    expect(formatMonthLong("2026-12")).toBe("Diciembre de 2026");
    expect(formatMonthLong("2027-01")).toBe("Enero de 2027");
    expect(formatMonthShort("2026-12")).toBe("dic");
    expect(formatMonthShort("2027-09")).toMatch(/^sept?$/);
  });
});

describe("formatRating", () => {
  it("media con un decimal y número de valoraciones", () => {
    expect(formatRating(4.5, 2)).toBe("4,5 de 5 (2 valoraciones)");
    expect(formatRating(3, 1)).toBe("3,0 de 5 (1 valoración)");
  });

  it("sin valoraciones", () => {
    expect(formatRating(null, 0)).toBe("Sin valoraciones");
  });
});
