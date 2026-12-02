import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { fetchHousePhotos, parseHousePhotosRow } from "@/lib/houses/photo-queries";

const HOUSE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const HOST = "11111111-1111-1111-1111-111111111111";

function fakeClient(result: { data: unknown; error: { message: string } | null }) {
  const filters: [string, unknown][] = [];
  const builder = {
    select: () => builder,
    eq: (column: string, value: unknown) => {
      filters.push([column, value]);
      return builder;
    },
    maybeSingle: () => Promise.resolve(result),
  };
  return { client: { from: () => builder } as unknown as SupabaseClient, filters };
}

const row = {
  id: HOUSE,
  title: "Casa del Olivo",
  house_photos: [
    { id: "p2", path: `${HOUSE}/b.webp`, position: 1 },
    { id: "p1", path: `${HOUSE}/a.webp`, position: 0 },
  ],
};

describe("parseHousePhotosRow", () => {
  it("ordena las fotos por position: la primera es la portada", () => {
    const house = parseHousePhotosRow(row);
    expect(house?.photos.map((photo) => photo.id)).toEqual(["p1", "p2"]);
  });

  it("devuelve null si el formato no es el esperado", () => {
    expect(parseHousePhotosRow({ ...row, house_photos: [{ id: "x" }] })).toBeNull();
    expect(parseHousePhotosRow(null)).toBeNull();
  });
});

describe("fetchHousePhotos", () => {
  it("lee la casa filtrando por id y por anfitrión", async () => {
    const { client, filters } = fakeClient({ data: row, error: null });
    const result = await fetchHousePhotos(client, HOST, HOUSE);

    expect(result.status).toBe("ok");
    expect(filters).toEqual([["id", HOUSE], ["host_id", HOST]]);
  });

  it("un id que no es uuid no llega a la base de datos", async () => {
    const { client, filters } = fakeClient({ data: row, error: null });
    expect(await fetchHousePhotos(client, HOST, "abc")).toEqual({ status: "not_found" });
    expect(filters).toEqual([]);
  });

  it("una casa ajena o inexistente es not_found", async () => {
    const { client } = fakeClient({ data: null, error: null });
    expect(await fetchHousePhotos(client, HOST, HOUSE)).toEqual({ status: "not_found" });
  });

  it("un fallo de la consulta o una fila malformada es error, nunca una lista vacía", async () => {
    const failing = fakeClient({ data: null, error: { message: "boom" } });
    expect(await fetchHousePhotos(failing.client, HOST, HOUSE)).toEqual({ status: "error" });
    const malformed = fakeClient({ data: { id: HOUSE }, error: null });
    expect(await fetchHousePhotos(malformed.client, HOST, HOUSE)).toEqual({ status: "error" });
  });
});
