import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { MY_REVIEWS_SELECT } from "@/lib/reviews/eligibility";
import { fetchMyReviews, fetchReviewTarget } from "@/lib/reviews/queries";

type Result = Readonly<{ data: unknown; error: { code?: string; message: string } | null }>;

/** Cliente falso: cada tabla devuelve su resultado y se registran las llamadas. */
function fakeClient(results: Readonly<Partial<Record<"bookings" | "reviews", Result>>>) {
  const calls: unknown[][] = [];
  const client = {
    from(table: "bookings" | "reviews") {
      calls.push(["from", table]);
      const result = results[table] ?? { data: [], error: null };
      const builder = {
        select(columns: string) {
          calls.push(["select", table, columns]);
          return builder;
        },
        eq(column: string, value: unknown) {
          calls.push(["eq", table, column, value]);
          return builder;
        },
        maybeSingle: () => Promise.resolve(result),
        then: (resolve: (value: Result) => unknown) => Promise.resolve(result).then(resolve),
      };
      return builder;
    },
  };
  return { client: client as unknown as SupabaseClient, calls };
}

const GUEST_ID = "33333333-3333-3333-3333-333333333333";
const BOOKING_ID = "b0000000-0000-0000-0000-000000000001";

const bookingRow = {
  id: BOOKING_ID,
  house_id: "a1000000-0000-0000-0000-000000000001",
  check_in: "2027-01-02",
  check_out: "2027-01-05",
  guests: 2,
  total_price: "300.00",
  status: "confirmed",
  cancelled_by: null,
  cancelled_at: null,
  houses: { title: "Casa del Olivo", province: "Teruel", house_photos: [] },
};

describe("fetchMyReviews", () => {
  it("una sola consulta filtrada por guest_id (sin N+1)", async () => {
    const { client, calls } = fakeClient({
      reviews: { data: [{ booking_id: BOOKING_ID, rating: 5, comment: "" }], error: null },
    });
    const result = await fetchMyReviews(client, GUEST_ID);
    expect(result.status).toBe("ok");
    expect(result.status === "ok" && result.reviews.get(BOOKING_ID)?.rating).toBe(5);
    expect(calls).toEqual([
      ["from", "reviews"],
      ["select", "reviews", MY_REVIEWS_SELECT],
      ["eq", "reviews", "guest_id", GUEST_ID],
    ]);
  });

  it("D-07: error de la consulta o fila malformada → error", async () => {
    expect(await fetchMyReviews(fakeClient({ reviews: { data: null, error: { message: "x" } } }).client, GUEST_ID)).toEqual({
      status: "error",
    });
    expect(
      await fetchMyReviews(fakeClient({ reviews: { data: [{ booking_id: "b" }], error: null } }).client, GUEST_ID),
    ).toEqual({ status: "error" });
  });
});

describe("fetchReviewTarget", () => {
  it("reserva propia sin valoración", async () => {
    const { client, calls } = fakeClient({
      bookings: { data: bookingRow, error: null },
      reviews: { data: [], error: null },
    });
    const result = await fetchReviewTarget(client, GUEST_ID, BOOKING_ID);
    expect(result).toMatchObject({ status: "ok", booking: { id: BOOKING_ID, houseTitle: "Casa del Olivo" }, review: null });
    expect(calls).toContainEqual(["eq", "bookings", "guest_id", GUEST_ID]);
    expect(calls).toContainEqual(["eq", "reviews", "booking_id", BOOKING_ID]);
  });

  it("reserva propia ya valorada", async () => {
    const { client } = fakeClient({
      bookings: { data: bookingRow, error: null },
      reviews: { data: [{ booking_id: BOOKING_ID, rating: 3, comment: "Bien" }], error: null },
    });
    expect(await fetchReviewTarget(client, GUEST_ID, BOOKING_ID)).toMatchObject({
      status: "ok",
      review: { bookingId: BOOKING_ID, rating: 3, comment: "Bien" },
    });
  });

  it("id no válido → not_found sin consultar", async () => {
    const { client, calls } = fakeClient({});
    expect(await fetchReviewTarget(client, GUEST_ID, "abc")).toEqual({ status: "not_found" });
    expect(calls).toEqual([]);
  });

  it("ajena o inexistente → not_found", async () => {
    const { client } = fakeClient({ bookings: { data: null, error: null } });
    expect(await fetchReviewTarget(client, GUEST_ID, BOOKING_ID)).toEqual({ status: "not_found" });
  });

  it("D-07: fallo de cualquiera de las dos consultas o fila malformada → error", async () => {
    const failing = { data: null, error: { message: "boom" } };
    expect(await fetchReviewTarget(fakeClient({ bookings: failing }).client, GUEST_ID, BOOKING_ID)).toEqual({
      status: "error",
    });
    expect(
      await fetchReviewTarget(
        fakeClient({ bookings: { data: bookingRow, error: null }, reviews: failing }).client,
        GUEST_ID,
        BOOKING_ID,
      ),
    ).toEqual({ status: "error" });
    expect(
      await fetchReviewTarget(fakeClient({ bookings: { data: { id: BOOKING_ID }, error: null } }).client, GUEST_ID, BOOKING_ID),
    ).toEqual({ status: "error" });
  });
});
