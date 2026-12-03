import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { fetchDeletableHouse } from "@/lib/houses/delete-queries";

const HOUSE_ID = "f6eb4baa-d138-4540-823c-19956308bd60";
const HOST_ID = "11111111-1111-1111-1111-111111111111";

type Result = Readonly<{ data: unknown; error: { message: string } | null }>;

/** Cliente falso: `houses` responde con `house` y `bookings` con `bookings`. */
function fakeClient(house: Result, bookings: Result) {
  const calls: unknown[][] = [];
  const client = {
    from(table: string) {
      calls.push(["from", table]);
      const result = table === "houses" ? house : bookings;
      const query = {
        select(columns: string) {
          calls.push(["select", columns]);
          return query;
        },
        eq(column: string, value: string) {
          calls.push(["eq", column, value]);
          return query;
        },
        limit(count: number) {
          calls.push(["limit", count]);
          return Promise.resolve(result);
        },
        maybeSingle: () => Promise.resolve(result),
      };
      return query;
    },
  };
  return { client: client as unknown as SupabaseClient, calls };
}

const ownHouse: Result = { data: { id: HOUSE_ID, title: "Casa del Olivo" }, error: null };
const noBookings: Result = { data: [], error: null };

describe("fetchDeletableHouse", () => {
  it("casa propia sin reservas: ok y hasBookings false", async () => {
    const { client, calls } = fakeClient(ownHouse, noBookings);
    await expect(fetchDeletableHouse(client, HOST_ID, HOUSE_ID)).resolves.toEqual({
      status: "ok",
      house: { id: HOUSE_ID, title: "Casa del Olivo", hasBookings: false },
    });
    // Solo casas del propio anfitrión y reservas de esa casa (cualquier estado: sin filtro de status).
    expect(calls).toContainEqual(["eq", "host_id", HOST_ID]);
    expect(calls).toContainEqual(["eq", "house_id", HOUSE_ID]);
    expect(calls.some((call) => call[1] === "status")).toBe(false);
  });

  it("con alguna reserva (también cancelada): hasBookings true", async () => {
    const { client } = fakeClient(ownHouse, { data: [{ id: "b1" }], error: null });
    const result = await fetchDeletableHouse(client, HOST_ID, HOUSE_ID);
    expect(result).toEqual({
      status: "ok",
      house: { id: HOUSE_ID, title: "Casa del Olivo", hasBookings: true },
    });
  });

  it("id que no es un UUID: no encontrada, sin consultar", async () => {
    const { client, calls } = fakeClient(ownHouse, noBookings);
    await expect(fetchDeletableHouse(client, HOST_ID, "no-es-uuid")).resolves.toEqual({
      status: "not_found",
    });
    expect(calls).toEqual([]);
  });

  it("casa ajena o inexistente: no encontrada, sin mirar las reservas", async () => {
    const { client, calls } = fakeClient({ data: null, error: null }, noBookings);
    await expect(fetchDeletableHouse(client, HOST_ID, HOUSE_ID)).resolves.toEqual({
      status: "not_found",
    });
    expect(calls.filter((call) => call[0] === "from")).toEqual([["from", "houses"]]);
  });

  it("fallo al leer la casa, al leer las reservas o fila malformada: error", async () => {
    const failed: Result = { data: null, error: { message: "boom" } };
    for (const [house, bookings] of [
      [failed, noBookings],
      [ownHouse, failed],
      [{ data: { id: HOUSE_ID }, error: null }, noBookings],
    ] as const) {
      const { client } = fakeClient(house, bookings);
      await expect(fetchDeletableHouse(client, HOST_ID, HOUSE_ID)).resolves.toEqual({
        status: "error",
      });
    }
  });
});
