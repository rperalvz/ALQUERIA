import { describe, expect, it } from "vitest";

import {
  HOST_STATS_PATH,
  adjacentMonths,
  isSelectableMonth,
  monthParamSchema,
  parseMonthParam,
  statsMonthHref,
} from "@/lib/stats/params";

const CURRENT = "2026-12";

describe("monthParamSchema (D-03)", () => {
  it("acepta AAAA-MM dentro de los años admitidos", () => {
    expect(monthParamSchema.safeParse("2027-02").success).toBe(true);
    expect(monthParamSchema.safeParse("2000-01").success).toBe(true);
    expect(monthParamSchema.safeParse("2100-12").success).toBe(true);
  });

  it("rechaza formatos, meses y años no válidos", () => {
    for (const value of ["2027-13", "2027-00", "2027-2", "1999-12", "2101-01", "abc", " 2027-02", 2027]) {
      expect(monthParamSchema.safeParse(value).success).toBe(false);
    }
  });
});

describe("parseMonthParam", () => {
  it("sin parámetro o vacío: el mes actual, sin aviso", () => {
    expect(parseMonthParam(undefined, CURRENT)).toEqual({ month: CURRENT, invalid: false });
    expect(parseMonthParam("", CURRENT)).toEqual({ month: CURRENT, invalid: false });
  });

  it("un mes válido se usa tal cual", () => {
    expect(parseMonthParam("2026-03", CURRENT)).toEqual({ month: "2026-03", invalid: false });
  });

  it("un valor no válido o repetido usa el mes actual y lo marca para avisar", () => {
    expect(parseMonthParam("2026-13", CURRENT)).toEqual({ month: CURRENT, invalid: true });
    expect(parseMonthParam("<script>", CURRENT)).toEqual({ month: CURRENT, invalid: true });
    expect(parseMonthParam(["2026-03", "2026-04"], CURRENT)).toEqual({ month: CURRENT, invalid: true });
  });
});

describe("enlaces de meses", () => {
  it("el mes actual va sin parámetro; los demás con ?mes=", () => {
    expect(statsMonthHref(CURRENT, CURRENT)).toBe(HOST_STATS_PATH);
    expect(statsMonthHref("2026-11", CURRENT)).toBe("/anfitrion/estadisticas?mes=2026-11");
  });

  it("mes anterior y siguiente, cruzando el año", () => {
    expect(adjacentMonths("2027-01")).toEqual({ previous: "2026-12", next: "2027-02" });
  });

  it("no enlaza meses fuera del rango admitido", () => {
    expect(adjacentMonths("2000-01")).toEqual({ previous: null, next: "2000-02" });
    expect(adjacentMonths("2100-12")).toEqual({ previous: "2100-11", next: null });
    expect(isSelectableMonth("1999-12")).toBe(false);
  });
});
