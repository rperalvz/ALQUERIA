import { describe, expect, it } from "vitest";

import { SEED_HOUSES } from "../../../supabase/seed/data.mts";
import { PROVINCES, isProvince } from "@/lib/houses/provinces";

describe("PROVINCES", () => {
  it("tiene las 50 provincias más Ceuta y Melilla", () => {
    expect(PROVINCES).toHaveLength(52);
    expect(PROVINCES).toContain("Ceuta");
    expect(PROVINCES).toContain("Melilla");
  });

  it("no tiene duplicados ni nombres vacíos o con espacios sobrantes", () => {
    expect(new Set(PROVINCES).size).toBe(PROVINCES.length);
    for (const province of PROVINCES) {
      expect(province).toBe(province.trim());
      expect(province.length).toBeGreaterThan(0);
    }
  });

  it("está ordenada alfabéticamente (es)", () => {
    const sorted = [...PROVINCES].sort((a, b) => a.localeCompare(b, "es"));
    expect([...PROVINCES]).toEqual(sorted);
  });

  it("incluye todas las provincias del seed, con el mismo nombre", () => {
    const seedProvinces = new Set(SEED_HOUSES.map((house) => house.province));
    expect(seedProvinces.size).toBeGreaterThan(0);
    for (const province of seedProvinces) {
      expect(PROVINCES as readonly string[]).toContain(province);
    }
  });
});

describe("isProvince", () => {
  it("acepta solo el nombre exacto de una provincia de la lista", () => {
    expect(isProvince("Girona")).toBe(true);
    expect(isProvince("girona")).toBe(false);
    expect(isProvince(" Girona")).toBe(false);
    expect(isProvince("Gerona")).toBe(false);
    expect(isProvince("")).toBe(false);
    expect(isProvince(42)).toBe(false);
  });
});
