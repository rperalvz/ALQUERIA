import { describe, expect, it } from "vitest";

import { REVIEW_MESSAGES, reviewErrorMessage } from "@/lib/reviews/errors";
import { REVIEW_FIELD_MESSAGES } from "@/lib/reviews/schema";

describe("reviewErrorMessage (D-07)", () => {
  it("V-02: 23505 (UNIQUE booking_id) → ya valorada", () => {
    expect(
      reviewErrorMessage({
        code: "23505",
        message: 'duplicate key value violates unique constraint "reviews_booking_id_key"',
      }),
    ).toEqual({ message: REVIEW_MESSAGES.alreadyReviewed });
  });

  it("V-01: 42501 (RLS) → no permitida", () => {
    expect(
      reviewErrorMessage({
        code: "42501",
        message: 'new row violates row-level security policy for table "reviews"',
      }),
    ).toEqual({ message: REVIEW_MESSAGES.forbidden });
  });

  it("V-03: 23514 de la nota o del comentario, con su campo", () => {
    expect(
      reviewErrorMessage({
        code: "23514",
        message: 'new row for relation "reviews" violates check constraint "reviews_rating_range"',
      }),
    ).toEqual({ field: "rating", message: REVIEW_FIELD_MESSAGES.ratingInvalid });
    expect(
      reviewErrorMessage({
        code: "23514",
        message: 'new row for relation "reviews" violates check constraint "reviews_comment_length"',
      }),
    ).toEqual({ field: "comment", message: REVIEW_FIELD_MESSAGES.commentTooLong });
    expect(reviewErrorMessage({ code: "23514", message: "otro check" })).toEqual({
      message: REVIEW_MESSAGES.invalidReview,
    });
  });

  it("23503 → la reserva no existe", () => {
    expect(reviewErrorMessage({ code: "23503", message: "fk" })).toEqual({
      message: REVIEW_MESSAGES.notFound,
    });
  });

  it("sesión caducada (PostgREST)", () => {
    for (const code of ["PGRST301", "PGRST303"]) {
      expect(reviewErrorMessage({ code, message: "JWT expired" })).toEqual({
        message: REVIEW_MESSAGES.sessionExpired,
      });
    }
  });

  it("cualquier otro error (o sin código) → genérico, sin detalles técnicos", () => {
    expect(reviewErrorMessage({ code: "XX000", message: "boom" })).toEqual({
      message: REVIEW_MESSAGES.generic,
    });
    expect(reviewErrorMessage({})).toEqual({ message: REVIEW_MESSAGES.generic });
  });
});
