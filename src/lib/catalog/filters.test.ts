import { describe, expect, it } from "vitest";

import { EMPTY_FILTERS, parseCatalogFilters } from "@/lib/catalog/filters";

const TODAY = "2027-03-10";

function parse(raw: Record<string, string | string[] | undefined>) {
  return parseCatalogFilters(raw, TODAY);
}

describe("parseCatalogFilters", () => {
  it("sin parámetros no aplica ningún filtro ni avisa", () => {
    expect(parse({})).toEqual({ filters: EMPTY_FILTERS, warnings: [] });
  });

  it("trata los campos vacíos del formulario como no informados", () => {
    const result = parse({
      province: "",
      guests: "",
      max_price: " ",
      check_in: "",
      check_out: "",
    });
    expect(result).toEqual({ filters: EMPTY_FILTERS, warnings: [] });
  });

  describe("provincia", () => {
    it("acepta y recorta la provincia", () => {
      expect(parse({ province: "  Teruel " }).filters.province).toBe("Teruel");
    });

    it("rechaza textos demasiado largos", () => {
      const result = parse({ province: "x".repeat(101) });
      expect(result.filters.province).toBeNull();
      expect(result.warnings).toHaveLength(1);
    });

    it("usa el primer valor si el parámetro se repite", () => {
      expect(parse({ province: ["Soria", "Teruel"] }).filters.province).toBe("Soria");
    });
  });

  describe("personas", () => {
    it("acepta enteros entre 1 y 50", () => {
      expect(parse({ guests: "4" }).filters.guests).toBe(4);
      expect(parse({ guests: "1" }).filters.guests).toBe(1);
      expect(parse({ guests: "50" }).filters.guests).toBe(50);
    });

    it.each(["0", "-2", "3.5", "abc", "51", "1e2", "99999"])("ignora %s con aviso", (value) => {
      const result = parse({ guests: value });
      expect(result.filters.guests).toBeNull();
      expect(result.warnings).toHaveLength(1);
    });
  });

  describe("precio máximo", () => {
    it("acepta enteros, decimales y coma decimal", () => {
      expect(parse({ max_price: "100" }).filters.maxPrice).toBe(100);
      expect(parse({ max_price: "85.5" }).filters.maxPrice).toBe(85.5);
      expect(parse({ max_price: "85,50" }).filters.maxPrice).toBe(85.5);
    });

    it.each(["0", "-10", "abc", "1.234", "100001", "Infinity", "1,2,3"])(
      "ignora %s con aviso",
      (value) => {
        const result = parse({ max_price: value });
        expect(result.filters.maxPrice).toBeNull();
        expect(result.warnings).toHaveLength(1);
      },
    );
  });

  describe("mascotas, piscina y wifi", () => {
    it("se activan con true, 1 u on", () => {
      expect(parse({ pets: "true", pool: "1", wifi: "on" }).filters).toMatchObject({
        pets: true,
        pool: true,
        wifi: true,
      });
    });

    it("cada uno actúa por separado", () => {
      expect(parse({ pool: "true" }).filters).toMatchObject({
        pets: false,
        pool: true,
        wifi: false,
      });
    });

    it("false, 0 y off no filtran y no avisan", () => {
      const result = parse({ pets: "false", pool: "0", wifi: "off" });
      expect(result.filters).toMatchObject({ pets: false, pool: false, wifi: false });
      expect(result.warnings).toEqual([]);
    });

    it("un valor desconocido se ignora con aviso", () => {
      const result = parse({ pets: "quizás" });
      expect(result.filters.pets).toBe(false);
      expect(result.warnings).toHaveLength(1);
    });
  });

  describe("fechas de disponibilidad", () => {
    it("acepta un rango válido", () => {
      expect(parse({ check_in: "2027-03-12", check_out: "2027-03-15" })).toEqual({
        filters: { ...EMPTY_FILTERS, dates: { checkIn: "2027-03-12", checkOut: "2027-03-15" } },
        warnings: [],
      });
    });

    it("acepta entrar hoy (hoy según Europe/Madrid)", () => {
      expect(parse({ check_in: TODAY, check_out: "2027-03-11" }).filters.dates).toEqual({
        checkIn: TODAY,
        checkOut: "2027-03-11",
      });
    });

    it("acepta una sola noche", () => {
      expect(parse({ check_in: "2027-03-12", check_out: "2027-03-13" }).filters.dates).not.toBeNull();
    });

    it("rechaza una entrada anterior a hoy", () => {
      const result = parse({ check_in: "2027-03-09", check_out: "2027-03-12" });
      expect(result.filters.dates).toBeNull();
      expect(result.warnings).toHaveLength(1);
    });

    it("rechaza salida igual o anterior a la entrada", () => {
      for (const checkOut of ["2027-03-12", "2027-03-11"]) {
        const result = parse({ check_in: "2027-03-12", check_out: checkOut });
        expect(result.filters.dates).toBeNull();
        expect(result.warnings).toHaveLength(1);
      }
    });

    it.each([
      ["2027-02-30", "2027-03-15"],
      ["12/03/2027", "2027-03-15"],
      ["2027-03-12", "mañana"],
      ["2027-3-12", "2027-3-15"],
    ])("rechaza fechas mal formadas (%s, %s)", (checkIn, checkOut) => {
      const result = parse({ check_in: checkIn, check_out: checkOut });
      expect(result.filters.dates).toBeNull();
      expect(result.warnings).toHaveLength(1);
    });

    it("pide ambas fechas si solo llega una", () => {
      for (const raw of [{ check_in: "2027-03-12" }, { check_out: "2027-03-15" }]) {
        const result = parse(raw);
        expect(result.filters.dates).toBeNull();
        expect(result.warnings).toHaveLength(1);
      }
    });
  });

  it("un parámetro inválido no impide aplicar los demás (filtros combinables)", () => {
    const result = parse({
      province: "Teruel",
      guests: "-1",
      max_price: "120",
      pool: "true",
      check_in: "2027-03-12",
      check_out: "2027-03-15",
    });
    expect(result.filters).toEqual({
      province: "Teruel",
      guests: null,
      maxPrice: 120,
      pets: false,
      pool: true,
      wifi: false,
      dates: { checkIn: "2027-03-12", checkOut: "2027-03-15" },
    });
    expect(result.warnings).toHaveLength(1);
  });
});
