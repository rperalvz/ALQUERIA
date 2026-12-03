import { describe, expect, it } from "vitest";

import { buildHouseConditions, excludeUnavailable } from "@/lib/catalog/conditions";
import { EMPTY_FILTERS } from "@/lib/catalog/filters";

describe("buildHouseConditions", () => {
  it("sin filtros no genera condiciones", () => {
    expect(buildHouseConditions(EMPTY_FILTERS)).toEqual([]);
  });

  it("provincia: igualdad", () => {
    expect(buildHouseConditions({ ...EMPTY_FILTERS, province: "Teruel" })).toEqual([
      { op: "eq", column: "province", value: "Teruel" },
    ]);
  });

  it("personas: max_guests >= n", () => {
    expect(buildHouseConditions({ ...EMPTY_FILTERS, guests: 6 })).toEqual([
      { op: "gte", column: "max_guests", value: 6 },
    ]);
  });

  it("precio máximo: price_per_night <= x", () => {
    expect(buildHouseConditions({ ...EMPTY_FILTERS, maxPrice: 90.5 })).toEqual([
      { op: "lte", column: "price_per_night", value: 90.5 },
    ]);
  });

  it("precio mínimo: price_per_night >= x", () => {
    expect(buildHouseConditions({ ...EMPTY_FILTERS, minPrice: 50 })).toEqual([
      { op: "gte", column: "price_per_night", value: 50 },
    ]);
  });

  it("rango de precio: mínimo y máximo a la vez", () => {
    expect(buildHouseConditions({ ...EMPTY_FILTERS, minPrice: 50, maxPrice: 120 })).toEqual([
      { op: "gte", column: "price_per_night", value: 50 },
      { op: "lte", column: "price_per_night", value: 120 },
    ]);
  });

  it("ignorePrice omite solo las condiciones de precio", () => {
    expect(
      buildHouseConditions(
        { ...EMPTY_FILTERS, minPrice: 50, maxPrice: 120, province: "Soria", pool: true },
        { ignorePrice: true },
      ),
    ).toEqual([
      { op: "eq", column: "province", value: "Soria" },
      { op: "eq", column: "has_pool", value: true },
    ]);
  });

  it("mascotas, piscina y wifi solo filtran cuando se activan (= true)", () => {
    expect(buildHouseConditions({ ...EMPTY_FILTERS, pets: true })).toEqual([
      { op: "eq", column: "pets_allowed", value: true },
    ]);
    expect(buildHouseConditions({ ...EMPTY_FILTERS, pool: true })).toEqual([
      { op: "eq", column: "has_pool", value: true },
    ]);
    expect(buildHouseConditions({ ...EMPTY_FILTERS, wifi: true })).toEqual([
      { op: "eq", column: "has_wifi", value: true },
    ]);
  });

  it("las fechas no generan condición sobre houses (van por la función de disponibilidad)", () => {
    expect(
      buildHouseConditions({
        ...EMPTY_FILTERS,
        dates: { checkIn: "2027-03-12", checkOut: "2027-03-15" },
      }),
    ).toEqual([]);
  });

  it("los filtros se combinan (AND)", () => {
    const conditions = buildHouseConditions({
      ...EMPTY_FILTERS,
      province: "Soria",
      guests: 2,
      minPrice: 30,
      maxPrice: 80,
      pets: true,
      pool: true,
      wifi: true,
    });
    expect(conditions).toHaveLength(7);
    expect(conditions.map((c) => c.column).sort()).toEqual(
      [
        "has_pool",
        "has_wifi",
        "max_guests",
        "pets_allowed",
        "price_per_night",
        "price_per_night",
        "province",
      ].sort(),
    );
  });
});

describe("excludeUnavailable", () => {
  const houses = [{ id: "a" }, { id: "b" }, { id: "c" }];

  it("quita las casas no disponibles y conserva el orden", () => {
    expect(excludeUnavailable(houses, new Set(["b"]))).toEqual([{ id: "a" }, { id: "c" }]);
  });

  it("sin casas ocupadas devuelve todas", () => {
    expect(excludeUnavailable(houses, new Set())).toEqual(houses);
  });

  it("ignora ids que no están en la lista y no la muta", () => {
    expect(excludeUnavailable(houses, new Set(["zzz"]))).toEqual(houses);
    expect(houses).toHaveLength(3);
  });

  it("si todas están ocupadas devuelve una lista vacía", () => {
    expect(excludeUnavailable(houses, new Set(["a", "b", "c"]))).toEqual([]);
  });
});
