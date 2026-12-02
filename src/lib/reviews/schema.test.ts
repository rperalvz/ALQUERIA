import { describe, expect, it } from "vitest";

import {
  REVIEW_COMMENT_MAX_LENGTH,
  REVIEW_FIELD_MESSAGES,
  countCharacters,
  normalizeComment,
  reviewBookingIdSchema,
  reviewFormSchema,
} from "@/lib/reviews/schema";

function issues(raw: unknown) {
  const result = reviewFormSchema.safeParse(raw);
  return result.success ? [] : result.error.issues.map((issue) => [issue.path[0], issue.message]);
}

describe("reviewFormSchema (V-03)", () => {
  it("acepta notas enteras de 1 a 5 y las convierte en número", () => {
    for (const rating of ["1", "2", "3", "4", "5", " 5 "]) {
      const result = reviewFormSchema.safeParse({ rating, comment: "" });
      expect(result.success).toBe(true);
      expect(result.data?.rating).toBe(Number(rating));
    }
  });

  it("rechaza notas fuera de 1–5, no enteras o que no son texto", () => {
    for (const rating of ["0", "6", "-1", "10", "3.5", "3,5", "abc", "1e0", 3, true]) {
      expect(issues({ rating, comment: "" })).toContainEqual([
        "rating",
        expect.stringMatching(/nota/i),
      ]);
    }
  });

  it("nota ausente o vacía → pide elegir una", () => {
    expect(issues({ comment: "" })).toContainEqual(["rating", REVIEW_FIELD_MESSAGES.ratingRequired]);
    expect(issues({ rating: "", comment: "" })).toContainEqual([
      "rating",
      REVIEW_FIELD_MESSAGES.ratingRequired,
    ]);
  });

  it("comentario opcional: ausente o vacío → cadena vacía", () => {
    expect(reviewFormSchema.parse({ rating: "4" }).comment).toBe("");
    expect(reviewFormSchema.parse({ rating: "4", comment: "" }).comment).toBe("");
    expect(reviewFormSchema.parse({ rating: "4", comment: "   \n " }).comment).toBe("");
  });

  it("recorta el comentario y normaliza los saltos de línea", () => {
    expect(reviewFormSchema.parse({ rating: "4", comment: "  Muy bien\r\nVolveremos  " }).comment).toBe(
      "Muy bien\nVolveremos",
    );
  });

  it("frontera de 1000 caracteres: 1000 sí, 1001 no", () => {
    const max = "a".repeat(REVIEW_COMMENT_MAX_LENGTH);
    expect(reviewFormSchema.safeParse({ rating: "5", comment: max }).success).toBe(true);
    expect(issues({ rating: "5", comment: `${max}a` })).toEqual([
      ["comment", REVIEW_FIELD_MESSAGES.commentTooLong],
    ]);
  });

  it("cuenta como Postgres (char_length): 1000 emojis caben, 1001 no", () => {
    expect(reviewFormSchema.safeParse({ rating: "5", comment: "😀".repeat(1000) }).success).toBe(true);
    expect(reviewFormSchema.safeParse({ rating: "5", comment: "😀".repeat(1001) }).success).toBe(false);
  });

  it("los espacios recortados y los \\r\\n no cuentan para el límite", () => {
    const max = "a".repeat(REVIEW_COMMENT_MAX_LENGTH);
    expect(reviewFormSchema.safeParse({ rating: "5", comment: `  ${max}  ` }).success).toBe(true);
    const withLines = `${"a".repeat(499)}\r\n${"b".repeat(500)}`;
    expect(reviewFormSchema.safeParse({ rating: "5", comment: withLines }).success).toBe(true);
  });

  it("un comentario que no es texto no es válido", () => {
    expect(issues({ rating: "5", comment: 42 })).toEqual([
      ["comment", REVIEW_FIELD_MESSAGES.commentInvalid],
    ]);
  });
});

describe("utilidades", () => {
  it("countCharacters cuenta puntos de código", () => {
    expect(countCharacters("abc")).toBe(3);
    expect(countCharacters("😀")).toBe(1);
    expect(countCharacters("ñ")).toBe(1);
  });

  it("normalizeComment", () => {
    expect(normalizeComment("\r\n hola \r adiós \n")).toBe("hola \n adiós");
  });

  it("reviewBookingIdSchema solo acepta UUID", () => {
    expect(reviewBookingIdSchema.safeParse("b0000000-0000-0000-0000-000000000001").success).toBe(true);
    for (const value of ["", "abc", " b0000000-0000-0000-0000-000000000001", 1, null]) {
      expect(reviewBookingIdSchema.safeParse(value).success).toBe(false);
    }
  });
});
