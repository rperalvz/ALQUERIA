import { describe, expect, it } from "vitest";

import { maxCheckOut, minCheckOut, reconcileCheckOut } from "@/lib/date-range";

const TODAY = "2027-01-10";

describe("minCheckOut", () => {
  it("es el día siguiente a la entrada", () => {
    expect(minCheckOut("2027-01-15", TODAY)).toBe("2027-01-16");
    expect(minCheckOut(TODAY, TODAY)).toBe("2027-01-11");
  });

  it("cruza meses, años y el 29 de febrero", () => {
    expect(minCheckOut("2027-01-31", TODAY)).toBe("2027-02-01");
    expect(minCheckOut("2027-12-31", TODAY)).toBe("2028-01-01");
    expect(minCheckOut("2028-02-28", TODAY)).toBe("2028-02-29");
    expect(minCheckOut("2027-02-28", TODAY)).toBe("2027-03-01");
  });

  it("sin entrada válida, o con una entrada pasada, es el día siguiente a hoy", () => {
    expect(minCheckOut("", TODAY)).toBe("2027-01-11");
    expect(minCheckOut("2027-02-30", TODAY)).toBe("2027-01-11");
    expect(minCheckOut("2027-01-05", TODAY)).toBe("2027-01-11");
  });
});

describe("maxCheckOut", () => {
  it("es la entrada más el máximo de noches", () => {
    expect(maxCheckOut("2027-12-15", 30)).toBe("2028-01-14");
  });

  it("sin límite o sin entrada válida no hay máximo", () => {
    expect(maxCheckOut("2027-12-15")).toBeUndefined();
    expect(maxCheckOut("", 30)).toBeUndefined();
  });
});

describe("reconcileCheckOut", () => {
  it("mantiene una salida posterior a la nueva entrada", () => {
    expect(reconcileCheckOut("2027-01-15", "2027-01-16")).toBe("2027-01-16");
    expect(reconcileCheckOut("2027-12-30", "2028-01-02")).toBe("2028-01-02");
  });

  it("vacía la salida si queda igual o anterior a la nueva entrada", () => {
    expect(reconcileCheckOut("2027-01-16", "2027-01-16")).toBe("");
    expect(reconcileCheckOut("2027-01-20", "2027-01-16")).toBe("");
    expect(reconcileCheckOut("2028-03-01", "2028-02-29")).toBe("");
  });

  it("vacía la salida si supera el máximo de noches", () => {
    expect(reconcileCheckOut("2027-01-10", "2027-01-20", 10)).toBe("2027-01-20");
    expect(reconcileCheckOut("2027-01-10", "2027-01-21", 10)).toBe("");
  });

  it("con fechas vacías o no válidas no cambia la salida", () => {
    expect(reconcileCheckOut("", "2027-01-16")).toBe("2027-01-16");
    expect(reconcileCheckOut("2027-01-20", "")).toBe("");
    expect(reconcileCheckOut("2027-01-20", "2027-02-30")).toBe("2027-02-30");
  });
});
