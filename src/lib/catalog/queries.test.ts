import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { EMPTY_FILTERS, type CatalogFilters } from "@/lib/catalog/filters";
import { fetchCatalog, fetchProvinces, uniqueProvinces } from "@/lib/catalog/queries";

type Result = Readonly<{ data: unknown; error: { message: string } | null }>;

type Call = readonly [string, ...unknown[]];

/** Cliente de Supabase falso: registra las llamadas y devuelve resultados fijos. */
function fakeClient(options: { houses: Result; rpc?: Result }) {
  const calls: Call[] = [];
  const builder = {
    eq(column: string, value: unknown) {
      calls.push(["eq", column, value]);
      return builder;
    },
    gte(column: string, value: unknown) {
      calls.push(["gte", column, value]);
      return builder;
    },
    lte(column: string, value: unknown) {
      calls.push(["lte", column, value]);
      return builder;
    },
    order() {
      return builder;
    },
    then(resolve: (result: Result) => void) {
      resolve(options.houses);
    },
  };
  const client = {
    from(table: string) {
      calls.push(["from", table]);
      return { select: () => builder };
    },
    rpc(fn: string, args: unknown) {
      calls.push(["rpc", fn, args]);
      return Promise.resolve(options.rpc ?? { data: [], error: null });
    },
  };
  return { client: client as unknown as SupabaseClient, calls };
}

function houseRow(id: string) {
  return {
    id,
    title: `Casa ${id}`,
    province: "Teruel",
    price_per_night: 100,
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
    expect(await fetchCatalog(client, withDates)).toEqual({ status: "ok", houses: [] });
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
