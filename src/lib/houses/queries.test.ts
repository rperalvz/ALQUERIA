import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { fetchDisplayNames, fetchHouseDetail, fetchHouseReviews } from "@/lib/houses/queries";

type Result = Readonly<{ data: unknown; error: { message: string } | null }>;
type Call = readonly [string, ...unknown[]];

/** Cliente de Supabase falso: registra las llamadas y devuelve un resultado fijo. */
function fakeClient(result: Result) {
  const calls: Call[] = [];
  const builder = {
    eq(column: string, value: unknown) {
      calls.push(["eq", column, value]);
      return builder;
    },
    in(column: string, values: unknown) {
      calls.push(["in", column, values]);
      return builder;
    },
    order(column: string, options: unknown) {
      calls.push(["order", column, options]);
      return builder;
    },
    maybeSingle() {
      return Promise.resolve(result);
    },
    then(resolve: (value: Result) => void) {
      resolve(result);
    },
  };
  const client = {
    from(table: string) {
      calls.push(["from", table]);
      return { select: () => builder };
    },
  };
  return { client: client as unknown as SupabaseClient, calls };
}

const ID = "f6eb4baa-d138-4540-823c-19956308bd60";
const ok = (data: unknown): Result => ({ data, error: null });
const failure: Result = { data: null, error: { message: "boom" } };

const houseRow = {
  id: ID,
  host_id: "h1",
  title: "Casa",
  description: "",
  province: "Teruel",
  price_per_night: 90,
  max_guests: 4,
  bedrooms: 2,
  pets_allowed: false,
  has_pool: false,
  has_wifi: true,
  house_photos: [],
};

describe("fetchHouseDetail", () => {
  it("devuelve la casa y filtra por id", async () => {
    const { client, calls } = fakeClient(ok(houseRow));
    const result = await fetchHouseDetail(client, ID);
    expect(result.status).toBe("ok");
    expect(calls).toContainEqual(["from", "houses"]);
    expect(calls).toContainEqual(["eq", "id", ID]);
  });

  it("un id que no es UUID es not_found y no consulta la base de datos", async () => {
    const { client, calls } = fakeClient(ok(houseRow));
    expect(await fetchHouseDetail(client, "abc")).toEqual({ status: "not_found" });
    expect(calls).toEqual([]);
  });

  it("una casa inexistente es not_found", async () => {
    const { client } = fakeClient(ok(null));
    expect(await fetchHouseDetail(client, ID)).toEqual({ status: "not_found" });
  });

  it("un fallo de la consulta es error (distinto de not_found)", async () => {
    const { client } = fakeClient(failure);
    expect(await fetchHouseDetail(client, ID)).toEqual({ status: "error" });
  });

  it("una fila malformada es error", async () => {
    const { client } = fakeClient(ok({ ...houseRow, title: 5 }));
    expect(await fetchHouseDetail(client, ID)).toEqual({ status: "error" });
  });
});

describe("fetchHouseReviews", () => {
  const reviewRow = {
    id: "r1",
    guest_id: "g1",
    rating: 5,
    comment: "",
    created_at: "2026-11-01T10:00:00+00:00",
  };

  it("lee las valoraciones de la casa", async () => {
    const { client, calls } = fakeClient(ok([reviewRow]));
    const result = await fetchHouseReviews(client, ID);
    expect(result.status === "ok" && result.reviews).toHaveLength(1);
    expect(calls).toContainEqual(["from", "reviews"]);
    expect(calls).toContainEqual(["eq", "house_id", ID]);
  });

  it("sin valoraciones es ok con lista vacía (no error)", async () => {
    const { client } = fakeClient(ok([]));
    expect(await fetchHouseReviews(client, ID)).toEqual({ status: "ok", reviews: [] });
  });

  it("un fallo o una fila malformada es error", async () => {
    expect(await fetchHouseReviews(fakeClient(failure).client, ID)).toEqual({ status: "error" });
    expect(
      await fetchHouseReviews(fakeClient(ok([{ ...reviewRow, rating: 9 }])).client, ID),
    ).toEqual({ status: "error" });
  });
});

describe("fetchDisplayNames", () => {
  it("lee la vista profile_names con los ids sin duplicados", async () => {
    const { client, calls } = fakeClient(ok([{ id: "h1", full_name: "Marta" }]));
    const names = await fetchDisplayNames(client, ["h1", "g1", "g1"]);
    expect(names?.get("h1")).toBe("Marta");
    expect(calls).toContainEqual(["from", "profile_names"]);
    expect(calls).toContainEqual(["in", "id", ["h1", "g1"]]);
  });

  it("sin ids no consulta", async () => {
    const { client, calls } = fakeClient(ok([]));
    expect(await fetchDisplayNames(client, [])).toEqual(new Map());
    expect(calls).toEqual([]);
  });

  it("si falla o es malformado devuelve null (los nombres son opcionales)", async () => {
    expect(await fetchDisplayNames(fakeClient(failure).client, ["h1"])).toBeNull();
    expect(await fetchDisplayNames(fakeClient(ok([{ id: "h1" }])).client, ["h1"])).toBeNull();
  });
});
