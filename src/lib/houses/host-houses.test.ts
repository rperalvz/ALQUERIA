import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { OWN_HOUSES_SELECT, fetchOwnHouses, parseOwnHouseRows } from "@/lib/houses/host-houses";

const row = {
  id: "a1000000-0000-0000-0000-000000000001",
  title: "Casa del Olivo",
  province: "Teruel",
  price_per_night: "85.50",
  max_guests: 4,
  bedrooms: 2,
  house_photos: [],
};

describe("parseOwnHouseRows", () => {
  it("convierte las filas (precio numeric como texto) y detecta si hay fotos", () => {
    expect(
      parseOwnHouseRows([row, { ...row, id: "b", house_photos: [{ path: "b/0.webp" }] }]),
    ).toEqual([
      {
        id: row.id,
        title: "Casa del Olivo",
        province: "Teruel",
        pricePerNight: 85.5,
        maxGuests: 4,
        bedrooms: 2,
        hasPhotos: false,
      },
      expect.objectContaining({ id: "b", hasPhotos: true }),
    ]);
  });

  it("una fila malformada invalida toda la lista", () => {
    expect(parseOwnHouseRows([{ ...row, max_guests: "4" }])).toBeNull();
    expect(parseOwnHouseRows(null)).toBeNull();
  });
});

function fakeClient(response: { data: unknown; error: { message: string } | null }) {
  const calls: unknown[][] = [];
  const builder = {
    select: (columns: string) => {
      calls.push(["select", columns]);
      return builder;
    },
    eq: (column: string, value: unknown) => {
      calls.push(["eq", column, value]);
      return builder;
    },
    order: (column: string, options?: unknown) => {
      calls.push(["order", column, options]);
      return options === undefined ? Promise.resolve(response) : builder;
    },
  };
  const client = {
    from: (table: string) => {
      calls.push(["from", table]);
      return builder;
    },
  };
  return { client: client as unknown as SupabaseClient, calls };
}

describe("fetchOwnHouses", () => {
  it("filtra por host_id y devuelve las casas", async () => {
    const { client, calls } = fakeClient({ data: [row], error: null });
    const result = await fetchOwnHouses(client, "host-1");

    expect(result).toMatchObject({ status: "ok", houses: [{ id: row.id }] });
    expect(calls).toContainEqual(["from", "houses"]);
    expect(calls).toContainEqual(["select", OWN_HOUSES_SELECT]);
    expect(calls).toContainEqual(["eq", "host_id", "host-1"]);
  });

  it("sin casas devuelve una lista vacía", async () => {
    const { client } = fakeClient({ data: [], error: null });
    expect(await fetchOwnHouses(client, "host-1")).toEqual({ status: "ok", houses: [] });
  });

  it("un fallo de la consulta es error, no una lista vacía", async () => {
    const { client } = fakeClient({ data: null, error: { message: "boom" } });
    expect(await fetchOwnHouses(client, "host-1")).toEqual({ status: "error" });
  });

  it("una fila malformada es error", async () => {
    const { client } = fakeClient({ data: [{ id: 1 }], error: null });
    expect(await fetchOwnHouses(client, "host-1")).toEqual({ status: "error" });
  });
});
