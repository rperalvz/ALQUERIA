import { describe, expect, it } from "vitest";

import {
  canReview,
  parseMyReviewRows,
  ratingLabel,
  ratingStars,
  reviewEligibility,
} from "@/lib/reviews/eligibility";

const TODAY = "2027-01-10";

describe("reviewEligibility (V-01, V-02)", () => {
  it("V-01: frontera de «hoy»: sale hoy sí, sale mañana no", () => {
    expect(reviewEligibility({ status: "confirmed", checkOut: "2027-01-10" }, false, TODAY)).toBe(
      "eligible",
    );
    expect(reviewEligibility({ status: "confirmed", checkOut: "2027-01-11" }, false, TODAY)).toBe(
      "not-finished",
    );
  });

  it("V-01: terminada hace tiempo → se puede valorar (sin plazo)", () => {
    expect(canReview({ status: "confirmed", checkOut: "2025-03-01" }, false, TODAY)).toBe(true);
  });

  it("V-01: cancelada → no, aunque haya terminado", () => {
    expect(reviewEligibility({ status: "cancelled", checkOut: "2027-01-05" }, false, TODAY)).toBe(
      "cancelled",
    );
    expect(reviewEligibility({ status: "cancelled", checkOut: "2027-02-05" }, false, TODAY)).toBe(
      "cancelled",
    );
  });

  it("V-02: ya valorada → no se puede volver a valorar", () => {
    expect(reviewEligibility({ status: "confirmed", checkOut: "2027-01-05" }, true, TODAY)).toBe(
      "already-reviewed",
    );
    expect(canReview({ status: "confirmed", checkOut: "2027-01-05" }, true, TODAY)).toBe(false);
  });

  it("cambio de mes y de año se comparan bien", () => {
    expect(canReview({ status: "confirmed", checkOut: "2026-12-31" }, false, "2027-01-01")).toBe(true);
    expect(canReview({ status: "confirmed", checkOut: "2027-01-01" }, false, "2026-12-31")).toBe(false);
  });
});

describe("parseMyReviewRows", () => {
  it("mapa reserva → valoración", () => {
    const map = parseMyReviewRows([
      { booking_id: "b1", rating: 5, comment: "Genial" },
      { booking_id: "b2", rating: 1, comment: "" },
    ]);
    expect(map?.get("b1")).toEqual({ bookingId: "b1", rating: 5, comment: "Genial" });
    expect(map?.get("b2")).toEqual({ bookingId: "b2", rating: 1, comment: "" });
    expect(map?.size).toBe(2);
  });

  it("sin filas → mapa vacío", () => {
    expect(parseMyReviewRows([])?.size).toBe(0);
  });

  it("fila malformada o nota fuera de rango → null (error de lectura)", () => {
    expect(parseMyReviewRows(null)).toBeNull();
    expect(parseMyReviewRows([{ booking_id: "b1", rating: 6, comment: "" }])).toBeNull();
    expect(parseMyReviewRows([{ booking_id: "b1", rating: 0, comment: "" }])).toBeNull();
    expect(parseMyReviewRows([{ booking_id: "b1", rating: 4 }])).toBeNull();
  });
});

describe("textos de la nota", () => {
  it("ratingLabel", () => {
    expect(ratingLabel(1)).toBe("1 estrella de 5");
    expect(ratingLabel(4)).toBe("4 estrellas de 5");
  });

  it("ratingStars", () => {
    expect(ratingStars(3)).toBe("★★★☆☆");
    expect(ratingStars(5)).toBe("★★★★★");
  });
});
