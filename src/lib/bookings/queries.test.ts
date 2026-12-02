import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { MY_BOOKINGS_SELECT } from "@/lib/bookings/my-bookings";
import { fetchMyBookings } from "@/lib/bookings/queries";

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
