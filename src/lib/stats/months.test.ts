import { describe, expect, it } from "vitest";

import {
  addMonths,
  currentMonthMadrid,
  daysInMonth,
  isYearMonth,
  monthEndExclusive,
  monthStart,
  monthsDateRange,
  monthsEndingAt,
} from "@/lib/stats/months";

describe("isYearMonth", () => {
  it("acepta AAAA-MM con mes 01–12", () => {
    expect(isYearMonth("2026-01")).toBe(true);
    expect(isYearMonth("2026-12")).toBe(true);
  });

  it("rechaza otros formatos", () => {
    for (const value of ["2026-13", "2026-00", "2026-1", "26-01", "2026-01-01", "", "2026/01"]) {
      expect(isYearMonth(value)).toBe(false);
    }
  });
});

describe("addMonths", () => {
  it("suma y resta meses, también cruzando el año", () => {
    expect(addMonths("2026-11", 1)).toBe("2026-12");
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2027-01", -1)).toBe("2026-12");
    expect(addMonths("2027-03", -11)).toBe("2026-04");
    expect(addMonths("2027-03", 24)).toBe("2029-03");
    expect(addMonths("2027-03", 0)).toBe("2027-03");
  });

  it("rechaza meses no válidos, cantidades no enteras y años fuera de 0000–9999", () => {
    expect(() => addMonths("2026-13", 1)).toThrow(RangeError);
    expect(() => addMonths("2026-01", 1.5)).toThrow(RangeError);
    expect(() => addMonths("9999-12", 1)).toThrow(RangeError);
    expect(() => addMonths("0000-01", -1)).toThrow(RangeError);
  });
});

describe("límites del mes", () => {
  it("el mes es [día 1, día 1 del mes siguiente)", () => {
    expect(monthStart("2026-12")).toBe("2026-12-01");
    expect(monthEndExclusive("2026-12")).toBe("2027-01-01");
    expect(monthEndExclusive("2027-02")).toBe("2027-03-01");
  });

  it("días del mes, incluido febrero bisiesto", () => {
    expect(daysInMonth("2027-01")).toBe(31);
    expect(daysInMonth("2027-04")).toBe(30);
    expect(daysInMonth("2027-02")).toBe(28);
    expect(daysInMonth("2028-02")).toBe(29);
    expect(daysInMonth("2100-02")).toBe(28);
    expect(daysInMonth("2000-02")).toBe(29);
  });

  it("monthStart rechaza un mes no válido", () => {
    expect(() => monthStart("2026-13")).toThrow(RangeError);
  });
});

describe("currentMonthMadrid", () => {
  it("usa el mes de Madrid, no el de UTC (fin de año)", () => {
    // 23:30 UTC del 31 de diciembre ya es 1 de enero en Madrid.
    expect(currentMonthMadrid(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01");
    expect(currentMonthMadrid(new Date("2026-12-31T22:30:00Z"))).toBe("2026-12");
  });
});

describe("monthsEndingAt", () => {
  it("devuelve los 12 meses que terminan en el elegido, del más antiguo al más reciente", () => {
    const months = monthsEndingAt("2027-03", 12);
    expect(months).toHaveLength(12);
    expect(months[0]).toBe("2026-04");
    expect(months[8]).toBe("2026-12");
    expect(months[9]).toBe("2027-01");
    expect(months[11]).toBe("2027-03");
  });

  it("un solo mes, y rechaza cantidades no válidas", () => {
    expect(monthsEndingAt("2027-03", 1)).toEqual(["2027-03"]);
    expect(() => monthsEndingAt("2027-03", 0)).toThrow(RangeError);
    expect(() => monthsEndingAt("2027-03", 2.5)).toThrow(RangeError);
  });
});

describe("monthsDateRange", () => {
  it("abarca del día 1 del primer mes al día 1 posterior al último", () => {
    expect(monthsDateRange(monthsEndingAt("2027-03", 12))).toEqual({
      start: "2026-04-01",
      endExclusive: "2027-04-01",
    });
  });

  it("sin meses es un error", () => {
    expect(() => monthsDateRange([])).toThrow(RangeError);
  });
});
