import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { EMPTY_FILTERS, type CatalogFilters } from "@/lib/catalog/filters";
import { fetchCatalog, fetchProvinces, uniqueProvinces } from "@/lib/catalog/queries";

type Result = Readonly<{ data: unknown; error: { message: string } | null }>;

type Call = readonly [string, ...unknown[]];

/**
 * Cliente de Supabase falso: registra las llamadas y devuelve resultados fijos.
 * La consulta de precios (`select("id, price_per_night")`) usa `prices`; el resto, `houses`.
 */
function fakeClient(options: { houses: Result; prices?: Result; rpc?: Result }) {
  const calls: Call[] = [];
  function makeBuilder(result: Result, label: string) {
    const builder = {
      eq(column: string, value: unknown) {
        calls.push([`${label}.eq`, column, value]);
        calls.push(["eq", column, value]);
        return builder;
      },
      gte(column: string, value: unknown) {
        calls.push([`${label}.gte`, column, value]);
        calls.push(["gte", column, value]);
        return builder;
      },
      lte(column: string, value: unknown) {
        calls.push([`${label}.lte`, column, value]);
        calls.push(["lte", column, value]);
        return builder;
      },
      order() {
        return builder;
      },
      then(resolve: (result: Result) => void) {
        resolve(result);
      },
    };
    return builder;
  }
  const client = {
    from(table: string) {
      calls.push(["from", table]);
      return {
        select(columns: string) {
          calls.push(["select", columns]);
          return columns === "id, price_per_night"
            ? makeBuilder(options.prices ?? options.houses, "prices")
            : makeBuilder(options.houses, "catalog");
        },
      };
    },
    rpc(fn: string, args: unknown) {
      calls.push(["rpc", fn, args]);
      return Promise.resolve(options.rpc ?? { data: [], error: null });
    },
  };
  return { client: client as unknown as SupabaseClient, calls };
}

function houseRow(id: string, price = 100) {
  return {
    id,
    title: `Casa ${id}`,
    province: "Teruel",
    price_per_night: price,
    max_guests: 4,
    bedrooms: 2,
    pets_allowed: false,
    has_pool: false,
    has_wifi: false,
    house_photos: [],
  };
}

const ok = (data: unknown): Result => ({ data, error: null });
const failure: Result = { data: null, error: { message: "boom" } };

const withDates: CatalogFilters = {
  ...EMPTY_FILTERS,
  dates: { checkIn: "2027-03-12", checkOut: "2027-03-15" },
};

describe("fetchCatalog", () => {
  it("sin filtros devuelve todas las casas y no llama a la disponibilidad", async () => {
    const { client, calls } = fakeClient({ houses: ok([houseRow("a"), houseRow("b")]) });
    const result = await fetchCatalog(client, EMPTY_FILTERS);
    expect(result.status === "ok" && result.houses.map((h) => h.id)).toEqual(["a", "b"]);
    expect(calls.some(([name]) => name === "rpc")).toBe(false);
  });

  it("aplica las condiciones de los filtros combinados sobre houses", async () => {
    const { client, calls } = fakeClient({ houses: ok([]) });
    await fetchCatalog(client, {
      ...EMPTY_FILTERS,
      province: "Soria",
      guests: 3,
      maxPrice: 90,
      pets: true,
      pool: true,
      wifi: true,
    });
    expect(calls).toEqual(
      expect.arrayContaining([
        ["from", "houses"],
        ["eq", "province", "Soria"],
        ["gte", "max_guests", 3],
        ["lte", "price_per_night", 90],
        ["eq", "pets_allowed", true],
        ["eq", "has_pool", true],
        ["eq", "has_wifi", true],
      ]),
    );
  });

  it("con fechas pide los ids no disponibles al RPC y excluye esas casas", async () => {
    const { client, calls } = fakeClient({
      houses: ok([houseRow("a"), houseRow("b"), houseRow("c")]),
      rpc: ok(["b"]),
    });
    const result = await fetchCatalog(client, withDates);
    expect(calls).toContainEqual([
      "rpc",
      "unavailable_house_ids",
      { p_check_in: "2027-03-12", p_check_out: "2027-03-15" },
    ]);
    expect(result.status === "ok" && result.houses.map((h) => h.id)).toEqual(["a", "c"]);
  });

  it("si todas las casas están ocupadas devuelve una lista vacía (estado vacío)", async () => {
    const { client } = fakeClient({ houses: ok([houseRow("a")]), rpc: ok(["a"]) });
    expect(await fetchCatalog(client, withDates)).toEqual({
      status: "ok",
      houses: [],
      priceSamples: [],
    });
  });

  it("combina fechas con otros filtros", async () => {
    const { client, calls } = fakeClient({
      houses: ok([houseRow("a"), houseRow("b")]),
      rpc: ok(["a"]),
    });
    const result = await fetchCatalog(client, { ...withDates, pool: true });
    expect(calls).toContainEqual(["eq", "has_pool", true]);
    expect(result.status === "ok" && result.houses.map((h) => h.id)).toEqual(["b"]);
  });

  it("error si falla la consulta de casas", async () => {
    const { client } = fakeClient({ houses: failure });
    expect(await fetchCatalog(client, EMPTY_FILTERS)).toEqual({ status: "error" });
  });

  it("error si falla la disponibilidad (no se muestra un catálogo sin filtrar)", async () => {
    const { client } = fakeClient({ houses: ok([houseRow("a")]), rpc: failure });
    expect(await fetchCatalog(client, withDates)).toEqual({ status: "error" });
  });

  it("error si la respuesta de la disponibilidad tiene un formato inesperado", async () => {
    const { client } = fakeClient({ houses: ok([houseRow("a")]), rpc: ok([{ x: 1 }]) });
    expect(await fetchCatalog(client, withDates)).toEqual({ status: "error" });
  });

  it("error si las filas de casas tienen un formato inesperado", async () => {
    const { client } = fakeClient({ houses: ok([{ id: "a" }]) });
    expect(await fetchCatalog(client, EMPTY_FILTERS)).toEqual({ status: "error" });
  });
});

describe("fetchCatalog: precio e histograma", () => {
  const priceFilter: CatalogFilters = { ...EMPTY_FILTERS, minPrice: 50, maxPrice: 120 };
  const priceRow = (id: string, price: number) => ({ id, price_per_night: price });

  it("aplica el rango de precio al catálogo (min <= precio <= max)", async () => {
    const { client, calls } = fakeClient({ houses: ok([]), prices: ok([]) });
    await fetchCatalog(client, priceFilter);
    expect(calls).toEqual(
      expect.arrayContaining([
        ["catalog.gte", "price_per_night", 50],
        ["catalog.lte", "price_per_night", 120],
      ]),
    );
  });

  it("sin filtro de precio los precios del histograma son los del catálogo (sin consulta extra)", async () => {
    const { client, calls } = fakeClient({
      houses: ok([houseRow("a", 60), houseRow("b", 90), houseRow("c", 200)]),
      rpc: ok(["c"]),
    });
    const result = await fetchCatalog(client, { ...EMPTY_FILTERS, pool: true, dates: withDates.dates });
    expect(result.status === "ok" && result.priceSamples).toEqual([60, 90]);
    expect(calls.filter(([name]) => name === "select")).toHaveLength(1);
    expect(calls.filter(([name]) => name === "rpc")).toHaveLength(1);
  });

  it("con filtro de precio, el histograma sale de otra consulta sin las condiciones de precio", async () => {
    const { client, calls } = fakeClient({
      houses: ok([houseRow("b", 90)]),
      prices: ok([priceRow("a", 20), priceRow("b", 90), priceRow("c", 300)]),
    });
    const result = await fetchCatalog(client, { ...priceFilter, province: "Soria" });
    expect(result.status === "ok" && result.houses.map((h) => h.id)).toEqual(["b"]);
    expect(result.status === "ok" && result.priceSamples).toEqual([20, 90, 300]);
    expect(calls).toContainEqual(["select", "id, price_per_night"]);
    expect(calls).toContainEqual(["prices.eq", "province", "Soria"]);
    expect(calls.some(([name]) => name === "prices.gte" || name === "prices.lte")).toBe(false);
  });

  it("con fechas y filtro de precio, el histograma excluye las casas no disponibles", async () => {
    const { client } = fakeClient({
      houses: ok([houseRow("a", 80)]),
      prices: ok([priceRow("a", 80), priceRow("b", 400), priceRow("c", 30)]),
      rpc: ok(["b"]),
    });
    const result = await fetchCatalog(client, { ...priceFilter, dates: withDates.dates });
    expect(result.status === "ok" && result.priceSamples).toEqual([80, 30]);
  });

  it("si falla la consulta de precios el catálogo sigue y el histograma se omite (null)", async () => {
    const { client } = fakeClient({ houses: ok([houseRow("a", 80)]), prices: failure });
    const result = await fetchCatalog(client, priceFilter);
    expect(result.status === "ok" && result.houses.map((h) => h.id)).toEqual(["a"]);
    expect(result.status === "ok" && result.priceSamples).toBeNull();
  });

  it("si la respuesta de precios tiene un formato inesperado el histograma se omite", async () => {
    const { client } = fakeClient({ houses: ok([houseRow("a")]), prices: ok([{ id: "a" }]) });
    const result = await fetchCatalog(client, priceFilter);
    expect(result.status === "ok" && result.priceSamples).toBeNull();
  });

  it("si falla la disponibilidad hay error aunque los precios lleguen (nunca un histograma sin filtrar)", async () => {
    const { client } = fakeClient({
      houses: ok([houseRow("a")]),
      prices: ok([priceRow("a", 80)]),
      rpc: failure,
    });
    expect(await fetchCatalog(client, { ...priceFilter, dates: withDates.dates })).toEqual({
      status: "error",
    });
  });

  it("los precios numéricos que llegan como texto (numeric) se convierten", async () => {
    const { client } = fakeClient({
      houses: ok([]),
      prices: ok([priceRow("a", "85.50" as unknown as number)]),
    });
    const result = await fetchCatalog(client, priceFilter);
    expect(result.status === "ok" && result.priceSamples).toEqual([85.5]);
  });
});

describe("uniqueProvinces", () => {
  it("quita duplicados y ordena alfabéticamente en español", () => {
    expect(
      uniqueProvinces([
        { province: "Teruel" },
        { province: "Álava" },
        { province: "Teruel" },
        { province: "Soria" },
      ]),
    ).toEqual(["Álava", "Soria", "Teruel"]);
  });
});

describe("fetchProvinces", () => {
  it("devuelve las provincias distintas", async () => {
    const { client } = fakeClient({
      houses: ok([{ province: "Teruel" }, { province: "Soria" }, { province: "Teruel" }]),
    });
    expect(await fetchProvinces(client)).toEqual({
      status: "ok",
      provinces: ["Soria", "Teruel"],
    });
  });

  it("devuelve error si falla la consulta", async () => {
    const { client } = fakeClient({ houses: failure });
    expect(await fetchProvinces(client)).toEqual({ status: "error" });
  });
});
