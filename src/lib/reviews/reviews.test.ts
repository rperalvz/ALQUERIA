import { describe, expect, it } from "vitest";

import {
  UNKNOWN_AUTHOR_NAME,
  attachAuthorNames,
  formatReviewDate,
  lookupName,
  parseProfileNames,
  parseReviewRows,
  sortReviewsNewestFirst,
  type Review,
} from "@/lib/reviews/reviews";

const rows = [
  { id: "r1", guest_id: "g1", rating: 5, comment: "Genial", created_at: "2026-11-01T10:00:00+00:00" },
  { id: "r2", guest_id: "g2", rating: 3, comment: "", created_at: "2026-11-20T09:30:00+00:00" },
  { id: "r3", guest_id: "g1", rating: 4, comment: "Bien", created_at: "2026-11-10T08:00:00.123456+00:00" },
];

describe("parseReviewRows", () => {
  it("convierte y ordena de más reciente a más antigua", () => {
    const reviews = parseReviewRows(rows);
    expect(reviews?.map((review) => review.id)).toEqual(["r2", "r3", "r1"]);
    expect(reviews?.[0]).toEqual({
      id: "r2",
      guestId: "g2",
      rating: 3,
      comment: "",
      createdAt: "2026-11-20T09:30:00+00:00",
    });
  });

  it("admite una lista vacía", () => {
    expect(parseReviewRows([])).toEqual([]);
  });

  it("devuelve null con filas malformadas", () => {
    expect(parseReviewRows(null)).toBeNull();
    expect(parseReviewRows({})).toBeNull();
    expect(parseReviewRows([{ ...rows[0], rating: 6 }])).toBeNull();
    expect(parseReviewRows([{ ...rows[0], rating: 0 }])).toBeNull();
    expect(parseReviewRows([{ ...rows[0], rating: 4.5 }])).toBeNull();
    expect(parseReviewRows([{ ...rows[0], rating: "5" }])).toBeNull();
    expect(parseReviewRows([{ ...rows[0], comment: null }])).toBeNull();
    expect(parseReviewRows([{ ...rows[0], created_at: "ayer" }])).toBeNull();
    expect(parseReviewRows([{ ...rows[0], guest_id: undefined }])).toBeNull();
  });
});

describe("sortReviewsNewestFirst", () => {
  const make = (id: string, createdAt: string): Review => ({
    id,
    guestId: "g",
    rating: 5,
    comment: "",
    createdAt,
  });

  it("desempata por id y no modifica la entrada", () => {
    const input = [
      make("b", "2026-11-01T10:00:00Z"),
      make("a", "2026-11-01T10:00:00Z"),
      make("c", "2026-12-01T10:00:00Z"),
    ];
    expect(sortReviewsNewestFirst(input).map((review) => review.id)).toEqual(["c", "a", "b"]);
    expect(input[0]?.id).toBe("b");
  });
});

describe("parseProfileNames / lookupName", () => {
  const names = parseProfileNames([
    { id: "g1", full_name: "  Ana López " },
    { id: "g2", full_name: "" },
  ]);

  it("construye un mapa id → nombre recortado", () => {
    expect(names?.get("g1")).toBe("Ana López");
  });

  it("devuelve null con filas malformadas", () => {
    expect(parseProfileNames([{ id: "g1" }])).toBeNull();
    expect(parseProfileNames("x")).toBeNull();
  });

  it("lookupName devuelve null si falta, está vacío o no hay mapa", () => {
    expect(lookupName(names, "g1")).toBe("Ana López");
    expect(lookupName(names, "g2")).toBeNull();
    expect(lookupName(names, "otro")).toBeNull();
    expect(lookupName(null, "g1")).toBeNull();
  });
});

describe("attachAuthorNames", () => {
  const reviews = parseReviewRows(rows) ?? [];

  it("pone a cada valoración el nombre de su autor", () => {
    const names = new Map([
      ["g1", "Ana"],
      ["g2", "Luis"],
    ]);
    expect(attachAuthorNames(reviews, names).map((review) => review.authorName)).toEqual([
      "Luis",
      "Ana",
      "Ana",
    ]);
  });

  it("usa un nombre genérico si el autor no está en la vista o no se pudo leer", () => {
    const partial = attachAuthorNames(reviews, new Map([["g1", "Ana"]]));
    expect(partial.map((review) => review.authorName)).toEqual([UNKNOWN_AUTHOR_NAME, "Ana", "Ana"]);
    const none = attachAuthorNames(reviews, null);
    expect(none.every((review) => review.authorName === UNKNOWN_AUTHOR_NAME)).toBe(true);
  });

  it("conserva el comentario vacío", () => {
    expect(attachAuthorNames(reviews, null)[0]?.comment).toBe("");
  });
});

describe("formatReviewDate", () => {
  it("formatea en es-ES y zona Europe/Madrid", () => {
    expect(formatReviewDate("2026-12-02T12:00:00Z")).toBe("2 dic 2026");
    // 23:30 UTC del 31 de diciembre ya es 1 de enero en Madrid.
    expect(formatReviewDate("2026-12-31T23:30:00Z")).toBe("1 ene 2027");
  });
});
