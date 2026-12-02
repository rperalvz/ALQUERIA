import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { monthsEndingAt } from "@/lib/stats/months";
import {
  STATS_BOOKINGS_SELECT,
  STATS_HOUSES_SELECT,
  STATS_REVIEWS_SELECT,
  fetchHostStatsData,
  parseStatsBookingRows,
  parseStatsHouseRows,
  parseStatsReviewRows,
} from "@/lib/stats/queries";

type Result = Readonly<{
  data: unknown;
  error: { message: string } | null;
  count?: number | null;
}>;

/**
 * Cliente de Supabase falso: devuelve un resultado por tabla y registra las
 * llamadas de cada consulta.
 */
function fakeClient(results: Readonly<Record<string, Result>>) {
  const calls: Array<{ table: string; ops: unknown[][] }> = [];
  const client = {
    from(table: string) {
      const ops: unknown[][] = [];
      calls.push({ table, ops });
      const result = results[table] ?? { data: null, error: { message: "tabla inesperada" } };
      const builder = {
        select(...args: unknown[]) {
          ops.push(["select", ...args]);
          return builder;
        },
        eq(...args: unknown[]) {
          ops.push(["eq", ...args]);
          return builder;
        },
        in(...args: unknown[]) {
          ops.push(["in", ...args]);
          return builder;
        },
        lt(...args: unknown[]) {
          ops.push(["lt", ...args]);
          return builder;
        },
        gt(...args: unknown[]) {
          ops.push(["gt", ...args]);
          return builder;
        },
        order(...args: unknown[]) {
          ops.push(["order", ...args]);
          return builder;
        },
        then(resolve: (value: Result & { count: number | null }) => void) {
          resolve({ count: null, ...result });
        },
      };
      return builder;
    },
  };
  return { client: client as unknown as SupabaseClient, calls };
}

const HOST = "11111111-1111-1111-1111-111111111111";
const GUEST = "33333333-3333-3333-3333-333333333333";
const H1 = "a1000000-0000-0000-0000-000000000001";
const H2 = "a1000000-0000-0000-0000-000000000002";
const FOREIGN = "f0000000-0000-0000-0000-000000000001";
const MONTHS = monthsEndingAt("2027-01", 12);

const bookingRow = {
  id: "b0000000-0000-0000-0000-000000000001",
  house_id: H1,
  guest_id: GUEST,
  check_in: "2027-01-10",
  check_out: "2027-01-13",
  total_price: 300.5,
  status: "confirmed",
  cancelled_by: null,
};

const houseRows = [
  { id: H1, title: "Casa del Olivo" },
  { id: H2, title: "Masía del Río" },
];

describe("parseStatsHouseRows", () => {
  it("convierte las casas y rechaza un formato inesperado", () => {
    expect(parseStatsHouseRows(houseRows)).toEqual(houseRows);
    expect(parseStatsHouseRows([])).toEqual([]);
    expect(parseStatsHouseRows(null)).toBeNull();
    expect(parseStatsHouseRows([{ id: H1 }])).toBeNull();
  });
});

describe("parseStatsBookingRows", () => {
  const ids = new Set([H1, H2]);

  it("convierte las filas con el importe en céntimos", () => {
    expect(parseStatsBookingRows([bookingRow], ids)).toEqual([
      {
        id: bookingRow.id,
        houseId: H1,
        guestId: GUEST,
        checkIn: "2027-01-10",
        checkOut: "2027-01-13",
        totalCents: 30_050,
        status: "confirmed",
        cancelledBy: null,
      },
    ]);
    // numeric puede llegar como texto.
    expect(parseStatsBookingRows([{ ...bookingRow, total_price: "85.55" }], ids)?.[0]?.totalCents).toBe(
      8_555,
    );
  });

  it("una reserva de una casa ajena es un error (nunca se cuenta)", () => {
    expect(parseStatsBookingRows([bookingRow, { ...bookingRow, house_id: FOREIGN }], ids)).toBeNull();
  });

  it("filas malformadas → null", () => {
    for (const bad of [
      { ...bookingRow, check_out: bookingRow.check_in },
      { ...bookingRow, check_in: "2027-02-30" },
      { ...bookingRow, status: "pending" },
      { ...bookingRow, total_price: -1 },
      { ...bookingRow, guest_id: null },
      { ...bookingRow, cancelled_by: "" },
    ]) {
      expect(parseStatsBookingRows([bad], ids)).toBeNull();
    }
    expect(parseStatsBookingRows(null, ids)).toBeNull();
  });
});

describe("parseStatsReviewRows", () => {
  const ids = new Set([H1]);

  it("convierte las valoraciones y rechaza notas fuera de rango o casas ajenas", () => {
    expect(parseStatsReviewRows([{ house_id: H1, rating: 5 }], ids)).toEqual([
      { houseId: H1, rating: 5 },
    ]);
    expect(parseStatsReviewRows([{ house_id: H1, rating: 6 }], ids)).toBeNull();
    expect(parseStatsReviewRows([{ house_id: H1, rating: 4.5 }], ids)).toBeNull();
    expect(parseStatsReviewRows([{ house_id: FOREIGN, rating: 5 }], ids)).toBeNull();
  });
});

describe("fetchHostStatsData", () => {
  const ok = {
    houses: { data: houseRows, error: null },
    bookings: { data: [bookingRow], error: null, count: 1 },
    reviews: { data: [{ house_id: H2, rating: 4 }], error: null, count: 1 },
  };

  it("lee sus casas y, en paralelo, sus reservas de la ventana y sus valoraciones (sin N+1)", async () => {
    const { client, calls } = fakeClient(ok);
    const result = await fetchHostStatsData(client, HOST, MONTHS);

    expect(result).toEqual({
      status: "ok",
      houses: houseRows,
      bookings: [expect.objectContaining({ id: bookingRow.id, totalCents: 30_050 })],
      reviews: [{ houseId: H2, rating: 4 }],
    });
    expect(calls.map((call) => call.table)).toEqual(["houses", "bookings", "reviews"]);

    const [houses, bookings, reviews] = calls;
    expect(houses?.ops).toContainEqual(["select", STATS_HOUSES_SELECT]);
    expect(houses?.ops).toContainEqual(["eq", "host_id", HOST]);

    // Solo las reservas de sus casas que tienen alguna noche en la ventana.
    expect(bookings?.ops).toContainEqual(["select", STATS_BOOKINGS_SELECT, { count: "exact" }]);
    expect(bookings?.ops).toContainEqual(["in", "house_id", [H1, H2]]);
    expect(bookings?.ops).toContainEqual(["lt", "check_in", "2027-02-01"]);
    expect(bookings?.ops).toContainEqual(["gt", "check_out", "2026-02-01"]);

    expect(reviews?.ops).toContainEqual(["select", STATS_REVIEWS_SELECT, { count: "exact" }]);
    expect(reviews?.ops).toContainEqual(["in", "house_id", [H1, H2]]);
  });

  it("no lee perfiles (P-01)", () => {
    for (const select of [STATS_HOUSES_SELECT, STATS_BOOKINGS_SELECT, STATS_REVIEWS_SELECT]) {
      expect(select).not.toContain("profiles");
    }
  });

  it("sin casas: no-houses, sin consultar reservas ni valoraciones", async () => {
    const { client, calls } = fakeClient({ houses: { data: [], error: null } });
    expect(await fetchHostStatsData(client, HOST, MONTHS)).toEqual({ status: "no-houses" });
    expect(calls.map((call) => call.table)).toEqual(["houses"]);
  });

  it("D-07: un fallo en cualquier consulta es error", async () => {
    for (const table of ["houses", "bookings", "reviews"] as const) {
      const { client } = fakeClient({ ...ok, [table]: { data: null, error: { message: "boom" } } });
      expect(await fetchHostStatsData(client, HOST, MONTHS)).toEqual({ status: "error" });
    }
  });

  it("D-07: filas malformadas o de casas ajenas son error, no estadísticas incompletas", async () => {
    const cases = [
      { ...ok, houses: { data: [{ id: H1 }], error: null } },
      { ...ok, bookings: { data: [{ ...bookingRow, house_id: FOREIGN }], error: null, count: 1 } },
      { ...ok, reviews: { data: [{ house_id: H1, rating: 0 }], error: null, count: 1 } },
    ];
    for (const results of cases) {
      const { client } = fakeClient(results);
      expect(await fetchHostStatsData(client, HOST, MONTHS)).toEqual({ status: "error" });
    }
  });

  it("D-07: una respuesta recortada por el límite de filas es error", async () => {
    const truncatedBookings = fakeClient({
      ...ok,
      bookings: { data: [bookingRow], error: null, count: 1001 },
    });
    expect(await fetchHostStatsData(truncatedBookings.client, HOST, MONTHS)).toEqual({
      status: "error",
    });
    const truncatedReviews = fakeClient({
      ...ok,
      reviews: { data: [], error: null, count: 3 },
    });
    expect(await fetchHostStatsData(truncatedReviews.client, HOST, MONTHS)).toEqual({
      status: "error",
    });
  });
});
