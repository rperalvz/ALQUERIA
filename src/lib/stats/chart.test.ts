import { describe, expect, it } from "vitest";

import { MIN_VISIBLE_BAR, indexOfMax, scaleBars } from "@/lib/stats/chart";

describe("scaleBars", () => {
  it("escala respecto al máximo", () => {
    expect(scaleBars([0, 50, 100], 200)).toEqual([0, 100, 200]);
  });

  it("sin valores positivos, todas a 0 (sin dividir entre 0)", () => {
    expect(scaleBars([0, 0, 0], 200)).toEqual([0, 0, 0]);
    expect(scaleBars([], 200)).toEqual([]);
  });

  it("un valor positivo muy pequeño sigue siendo visible", () => {
    expect(scaleBars([1, 100_000], 200)[0]).toBe(MIN_VISIBLE_BAR);
  });

  it("rechaza valores negativos o no finitos y alturas no válidas", () => {
    expect(() => scaleBars([-1], 200)).toThrow(RangeError);
    expect(() => scaleBars([Number.NaN], 200)).toThrow(RangeError);
    expect(() => scaleBars([1], 0)).toThrow(RangeError);
  });
});

describe("indexOfMax", () => {
  it("índice del primer máximo, o null si no hay valores positivos", () => {
    expect(indexOfMax([1, 5, 5, 2])).toBe(1);
    expect(indexOfMax([0, 0])).toBeNull();
    expect(indexOfMax([])).toBeNull();
  });
});
