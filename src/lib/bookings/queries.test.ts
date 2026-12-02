import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { HOST_BOOKINGS_SELECT } from "@/lib/bookings/host-bookings";
import { MY_BOOKINGS_SELECT } from "@/lib/bookings/my-bookings";
import { fetchHostBookings, fetchMyBookings } from "@/lib/bookings/queries";

type Result = Readonly<{ data: unknown; error: { message: string } | null }>;

/** Cliente de Supabase falso: registra las llamadas y devuelve un resultado fijo. */
function fakeClient(result: Result) {
  const calls: unknown[][] = [];
  const builder = {
    eq(column: string, value: unknown) {
      calls.push(["eq", column, value]);
      return builder;
    },
    order(column: string, options: unknown) {
      calls.push(["order", column, options]);
      return builder;
    },
    then(resolve: (value: Result) => void) {
      resolve(result);
    },
  };
  const client = {
    from(table: string) {
      calls.push(["from", table]);
      return {
        select(columns: string) {
          calls.push(["select", columns]);
          return builder;
        },
      };
    },
  };
  return { client: client as unknown as SupabaseClient, calls };
}

const GUEST_ID = "33333333-3333-3333-3333-333333333333";

const row = {
  id: "b0000000-0000-0000-0000-000000000001",
  house_id: "a1000000-0000-0000-0000-000000000001",
  check_in: "2027-01-15",
  check_out: "2027-01-18",
  guests: 2,
  total_price: 300,
  status: "confirmed",
  cancelled_by: null,
  cancelled_at: null,
  houses: { title: "Casa", province: "Teruel", house_photos: [] },
};

describe("fetchMyBookings", () => {
  it("lee bookings con la casa y filtra por guest_id además de por RLS (sin profiles, P-01)", async () => {
    const { client, calls } = fakeClient({ data: [row], error: null });
    const result = await fetchMyBookings(client, GUEST_ID);

    expect(result).toMatchObject({ status: "ok", bookings: [{ id: row.id, totalCents: 30_000 }] });
    expect(calls).toContainEqual(["from", "bookings"]);
    expect(calls).toContainEqual(["select", MY_BOOKINGS_SELECT]);
    expect(calls).toContainEqual(["eq", "guest_id", GUEST_ID]);
    expect(MY_BOOKINGS_SELECT).not.toContain("profiles");
  });

  it("sin reservas devuelve una lista vacía", async () => {
    const { client } = fakeClient({ data: [], error: null });
    expect(await fetchMyBookings(client, GUEST_ID)).toEqual({ status: "ok", bookings: [] });
  });

  it("D-07: un fallo de la consulta o una fila malformada es error, no una lista vacía", async () => {
    const failed = fakeClient({ data: null, error: { message: "boom" } });
    expect(await fetchMyBookings(failed.client, GUEST_ID)).toEqual({ status: "error" });

    const malformed = fakeClient({ data: [{ ...row, houses: null }], error: null });
    expect(await fetchMyBookings(malformed.client, GUEST_ID)).toEqual({ status: "error" });
  });
});

describe("fetchHostBookings (T10: el host solo ve reservas de sus casas)", () => {
  const HOST_ID = "11111111-1111-1111-1111-111111111111";
  const H1 = "a1000000-0000-0000-0000-000000000001";
  const H2 = "a1000000-0000-0000-0000-000000000002";
  const OTHER_HOUSE = "a1000000-0000-0000-0000-0000000000ff";
  const houses = [
    { id: H1, title: "Casa del Olivo" },
    { id: H2, title: "Masía del Río" },
  ];
  const hostRow = { ...row, guest_id: GUEST_ID };

  type Responses = Readonly<{
    houses?: Result;
    bookings?: Result;
    profile_names?: Result | "throw";
  }>;

  /** Cliente falso con una respuesta por tabla; registra las llamadas por tabla. */
  function fakeHostClient(responses: Responses) {
    const calls: unknown[][] = [];
    const client = {
      from(table: keyof Responses) {
        calls.push([table, "from"]);
        const response = responses[table] ?? { data: [], error: null };
        const builder = {
          select(columns: string) {
            calls.push([table, "select", columns]);
            return builder;
          },
          eq(column: string, value: unknown) {
            calls.push([table, "eq", column, value]);
            return builder;
          },
          in(column: string, values: unknown) {
            calls.push([table, "in", column, values]);
            return builder;
          },
          order(column: string, options: unknown) {
            calls.push([table, "order", column, options]);
            return builder;
          },
          then(resolve: (value: Result) => void, reject: (reason: unknown) => void) {
            if (response === "throw") {
              reject(new Error("network"));
            } else {
              resolve(response);
            }
          },
        };
        return builder;
      },
    };
    return { client: client as unknown as SupabaseClient, calls };
  }

  it("lee sus casas por host_id y sus reservas por house_id, con el nombre del inquilino", async () => {
    const { client, calls } = fakeHostClient({
      houses: { data: houses, error: null },
      bookings: { data: [hostRow], error: null },
      profile_names: { data: [{ id: GUEST_ID, full_name: "Gema Guest" }], error: null },
    });
    const result = await fetchHostBookings(client, HOST_ID, { kind: "all" });

    expect(result).toMatchObject({
      status: "ok",
      houses,
      selectedHouseId: null,
      bookings: [{ id: row.id, guestId: GUEST_ID, guestName: "Gema Guest" }],
    });
    expect(calls).toContainEqual(["houses", "eq", "host_id", HOST_ID]);
    expect(calls).toContainEqual(["bookings", "select", HOST_BOOKINGS_SELECT]);
    expect(calls).toContainEqual(["bookings", "in", "house_id", [H1, H2]]);
    // Los nombres salen de profile_names (P-01), nunca de profiles.
    expect(calls).toContainEqual(["profile_names", "in", "id", [GUEST_ID]]);
    expect(calls.some((call) => call[0] === "profiles")).toBe(false);
  });

  it("una reserva de una casa que no es suya en la respuesta es un error, no se muestra", async () => {
    const { client } = fakeHostClient({
      houses: { data: houses, error: null },
      bookings: { data: [{ ...hostRow, house_id: OTHER_HOUSE }], error: null },
    });
    expect(await fetchHostBookings(client, HOST_ID, { kind: "all" })).toEqual({ status: "error" });
  });

  it("filtro por una casa suya: solo consulta esa casa", async () => {
    const { client, calls } = fakeHostClient({
      houses: { data: houses, error: null },
      bookings: { data: [hostRow], error: null },
    });
    const result = await fetchHostBookings(client, HOST_ID, { kind: "house", houseId: H1 });
    expect(result).toMatchObject({ status: "ok", selectedHouseId: H1 });
    expect(calls).toContainEqual(["bookings", "in", "house_id", [H1]]);
  });

  it("filtro por una casa ajena o inválida: no consulta reservas", async () => {
    for (const filter of [{ kind: "house", houseId: OTHER_HOUSE }, { kind: "invalid" }] as const) {
      const { client, calls } = fakeHostClient({ houses: { data: houses, error: null } });
      expect(await fetchHostBookings(client, HOST_ID, filter)).toEqual({
        status: "unknown-house",
        houses,
      });
      expect(calls.some((call) => call[0] === "bookings")).toBe(false);
    }
  });

  it("sin casas: no consulta reservas", async () => {
    const { client, calls } = fakeHostClient({ houses: { data: [], error: null } });
    expect(await fetchHostBookings(client, HOST_ID, { kind: "all" })).toEqual({ status: "no-houses" });
    expect(calls.some((call) => call[0] === "bookings")).toBe(false);
  });

  it("con casas pero sin reservas: lista vacía", async () => {
    const { client } = fakeHostClient({
      houses: { data: houses, error: null },
      bookings: { data: [], error: null },
    });
    expect(await fetchHostBookings(client, HOST_ID, { kind: "all" })).toMatchObject({
      status: "ok",
      bookings: [],
    });
  });

  it("D-07: fallo al leer casas o reservas, o filas malformadas → error", async () => {
    const cases: Responses[] = [
      { houses: { data: null, error: { message: "boom" } } },
      { houses: { data: [{ id: H1 }], error: null } },
      { houses: { data: houses, error: null }, bookings: { data: null, error: { message: "boom" } } },
      { houses: { data: houses, error: null }, bookings: { data: [{ ...hostRow, guest_id: null }], error: null } },
    ];
    for (const responses of cases) {
      const { client } = fakeHostClient(responses);
      expect(await fetchHostBookings(client, HOST_ID, { kind: "all" })).toEqual({ status: "error" });
    }
  });

  it("si los nombres no se pueden leer, «Inquilino» y la lista sale igual", async () => {
    for (const names of [{ data: null, error: { message: "boom" } }, "throw"] as const) {
      const { client } = fakeHostClient({
        houses: { data: houses, error: null },
        bookings: { data: [hostRow], error: null },
        profile_names: names,
      });
      expect(await fetchHostBookings(client, HOST_ID, { kind: "all" })).toMatchObject({
        status: "ok",
        bookings: [{ id: row.id, guestName: "Inquilino" }],
      });
    }
  });
});
