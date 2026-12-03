import { describe, expect, it } from "vitest";

import { computeReviewStats, formatAverage, starShare } from "@/lib/reviews/stats";

describe("computeReviewStats", () => {
  it("sin valoraciones: 0, sin media y distribución a cero", () => {
    expect(computeReviewStats([])).toEqual({
      count: 0,
      average: null,
      distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    });
  });

  it("una valoración", () => {
    expect(computeReviewStats([4])).toEqual({
      count: 1,
      average: 4,
      distribution: { 1: 0, 2: 0, 3: 0, 4: 1, 5: 0 },
    });
  });

  it("varias valoraciones: cuenta y distribución", () => {
    const stats = computeReviewStats([5, 5, 4, 1, 3, 5]);
    expect(stats.count).toBe(6);
    expect(stats.distribution).toEqual({ 1: 1, 2: 0, 3: 1, 4: 1, 5: 3 });
    expect(stats.average).toBe(3.8); // 23 / 6 = 3,8333…
  });

  it("redondea a un decimal", () => {
    expect(computeReviewStats([5, 4, 4]).average).toBe(4.3); // 4,333…
    expect(computeReviewStats([5, 5, 4]).average).toBe(4.7); // 4,666…
    expect(computeReviewStats([1, 1, 2]).average).toBe(1.3); // 1,333…
  });

  it("las mitades redondean hacia arriba sin errores de coma flotante", () => {
    expect(computeReviewStats([4, 4, 4, 5]).average).toBe(4.3); // 4,25
    expect(computeReviewStats([4, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5]).average).toBe(5); // 4,95
    expect(computeReviewStats([1, 2]).average).toBe(1.5);
  });

  it("rechaza notas fuera de rango o no enteras", () => {
    expect(() => computeReviewStats([0])).toThrow(RangeError);
    expect(() => computeReviewStats([6])).toThrow(RangeError);
    expect(() => computeReviewStats([3.5])).toThrow(RangeError);
    expect(() => computeReviewStats([Number.NaN])).toThrow(RangeError);
  });
});

describe("starShare", () => {
  it("calcula el porcentaje entero", () => {
    expect(starShare(1, 4)).toBe(25);
    expect(starShare(1, 3)).toBe(33);
    expect(starShare(2, 3)).toBe(67);
    expect(starShare(3, 3)).toBe(100);
  });

  it("sin total devuelve 0", () => {
    expect(starShare(0, 0)).toBe(0);
  });
});

describe("formatAverage", () => {
  it("usa coma decimal y un decimal", () => {
    expect(formatAverage(4.5)).toBe("4,5");
    expect(formatAverage(4)).toBe("4,0");
  });

  it("sin media devuelve null", () => {
    expect(formatAverage(null)).toBeNull();
  });
});
