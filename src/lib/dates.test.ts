import { describe, expect, it } from "vitest";

import { isValidIsoDate, todayMadrid } from "@/lib/dates";

describe("todayMadrid", () => {
  it("usa la fecha de Madrid, no la de UTC (verano, UTC+2)", () => {
    // 22:30 UTC del 10 de julio ya es 00:30 del 11 en Madrid.
    expect(todayMadrid(new Date("2027-07-10T22:30:00Z"))).toBe("2027-07-11");
  });

  it("usa la fecha de Madrid en invierno (UTC+1)", () => {
    expect(todayMadrid(new Date("2027-01-10T22:59:00Z"))).toBe("2027-01-10");
    expect(todayMadrid(new Date("2027-01-10T23:00:00Z"))).toBe("2027-01-11");
  });
});

describe("isValidIsoDate", () => {
  it("acepta fechas reales", () => {
    expect(isValidIsoDate("2027-02-28")).toBe(true);
    expect(isValidIsoDate("2028-02-29")).toBe(true);
  });

  it("rechaza formatos incorrectos y fechas inexistentes", () => {
    expect(isValidIsoDate("2027-02-29")).toBe(false);
    expect(isValidIsoDate("2027-13-01")).toBe(false);
    expect(isValidIsoDate("2027-1-1")).toBe(false);
    expect(isValidIsoDate("01/02/2027")).toBe(false);
    expect(isValidIsoDate("")).toBe(false);
  });
});
