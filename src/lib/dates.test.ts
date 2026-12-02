import { describe, expect, it } from "vitest";

import { addDays, daysBetween, isValidIsoDate, todayMadrid } from "@/lib/dates";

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

describe("daysBetween", () => {
  it("cuenta días de calendario, también entre meses y años", () => {
    expect(daysBetween("2027-01-10", "2027-01-13")).toBe(3);
    expect(daysBetween("2027-01-30", "2027-02-02")).toBe(3);
    expect(daysBetween("2027-12-30", "2028-01-02")).toBe(3);
    expect(daysBetween("2027-01-13", "2027-01-10")).toBe(-3);
    expect(daysBetween("2027-01-10", "2027-01-10")).toBe(0);
  });

  it("tiene en cuenta los años bisiestos y no le afecta el cambio de hora", () => {
    expect(daysBetween("2028-02-28", "2028-03-01")).toBe(2);
    expect(daysBetween("2027-02-28", "2027-03-01")).toBe(1);
    // Cambios de hora en Madrid: 28-03-2027 y 31-10-2027.
    expect(daysBetween("2027-03-27", "2027-03-29")).toBe(2);
    expect(daysBetween("2027-10-30", "2027-11-01")).toBe(2);
  });
});

describe("addDays", () => {
  it("suma y resta días cruzando meses, años y el 29 de febrero", () => {
    expect(addDays("2027-01-31", 1)).toBe("2027-02-01");
    expect(addDays("2027-12-31", 1)).toBe("2028-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });
});
