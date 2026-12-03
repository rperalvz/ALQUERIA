import { describe, expect, it } from "vitest";

import {
  buildPriceHistogram,
  describeBin,
  isBinSelected,
  niceStep,
  TARGET_BINS,
  type PriceHistogram,
} from "@/lib/catalog/price-histogram";

function histogram(prices: number[]): PriceHistogram {
  const result = buildPriceHistogram(prices);
  if (result === null) {
    throw new Error("se esperaba un histograma");
  }
  return result;
}

describe("niceStep", () => {
  it.each([
    [0, 1],
    [0.4, 1],
    [1, 1],
    [1.1, 2],
    [2, 2],
    [3, 5],
    [5.5, 10],
    [12.5, 20],
    [23, 50],
    [51, 100],
    [1000, 1000],
  ])("niceStep(%s) = %s", (raw, expected) => {
    expect(niceStep(raw)).toBe(expected);
  });
});

describe("buildPriceHistogram", () => {
  it("sin casas devuelve null (nada que dibujar)", () => {
    expect(buildPriceHistogram([])).toBeNull();
  });

  it("ignora precios no finitos o negativos", () => {
    expect(buildPriceHistogram([Number.NaN, Infinity, -5])).toBeNull();
    expect(histogram([Number.NaN, 80, -1]).total).toBe(1);
  });

  it("la escala va del mínimo real al máximo real redondeados a un paso bonito", () => {
    // rango 160 → 160 / 8 = 20 → paso 20; 62 → 60 y 218 → 220
    const h = histogram([62, 90, 150, 218]);
    expect(h.step).toBe(20);
    expect(h.min).toBe(60);
    expect(h.max).toBe(220);
    expect(h.bins).toHaveLength(8);
    expect(h.bins[0]).toEqual({ from: 60, to: 80, count: 1 });
    expect(h.bins[7]).toEqual({ from: 200, to: 220, count: 1 });
  });

  it("cuenta cada precio en su tramo y el total coincide con las casas", () => {
    const prices = [62, 70, 90, 150, 151, 218];
    const h = histogram(prices);
    expect(h.bins.reduce((sum, bin) => sum + bin.count, 0)).toBe(prices.length);
    expect(h.total).toBe(prices.length);
    expect(h.maxCount).toBe(Math.max(...h.bins.map((bin) => bin.count)));
    expect(h.bins.find((bin) => bin.from === 60)?.count).toBe(2);
    expect(h.bins.find((bin) => bin.from === 140)?.count).toBe(2);
  });

  it("un precio exactamente en un límite entra en el tramo siguiente; el máximo exacto, en el último", () => {
    const h = histogram([60, 80, 220]);
    expect(h.bins[0]?.count).toBe(1); // 60
    expect(h.bins[1]?.count).toBe(1); // 80 → [80, 100)
    expect(h.bins[h.bins.length - 1]?.count).toBe(1); // 220 = max, último tramo
    expect(h.total).toBe(3);
  });

  it("los precios con decimales se redondean solo en los límites de la escala", () => {
    const h = histogram([85.5, 99.99, 140.25]);
    expect(h.min).toBeLessThanOrEqual(85.5);
    expect(h.max).toBeGreaterThanOrEqual(140.25);
    expect(Number.isInteger(h.min) && Number.isInteger(h.max)).toBe(true);
    expect(h.total).toBe(3);
  });

  it("todas las casas con el mismo precio: un único tramo, sin NaN ni división por cero", () => {
    const h = histogram([100, 100, 100]);
    expect(h.bins).toEqual([{ from: 100, to: 120, count: 3 }]);
    expect(h).toMatchObject({ min: 100, max: 120, step: 20, total: 3, maxCount: 3 });
  });

  it("una sola casa también funciona", () => {
    const h = histogram([85.5]);
    expect(h.bins).toHaveLength(1);
    expect(h.bins[0]?.count).toBe(1);
    expect(h.min).toBeLessThanOrEqual(85.5);
    expect(h.max).toBeGreaterThan(85.5);
  });

  it("precio 0: escala 0–1 con un tramo", () => {
    expect(histogram([0]).bins).toEqual([{ from: 0, to: 1, count: 1 }]);
  });

  it("nunca produce NaN ni infinitos y los tramos son contiguos (varios casos)", () => {
    const cases = [
      [1, 2, 3],
      [49.99, 50],
      [10, 10000],
      [0.5, 0.75],
      [99999.99, 100000],
      [30, 35, 41, 55, 70, 85, 99, 120, 140, 200],
    ];
    for (const prices of cases) {
      const h = histogram(prices);
      expect(h.bins.length).toBeGreaterThanOrEqual(1);
      expect(h.bins.length).toBeLessThan(TARGET_BINS + 2);
      let previousTo = h.min;
      for (const bin of h.bins) {
        expect(Number.isFinite(bin.from) && Number.isFinite(bin.to)).toBe(true);
        expect(bin.from).toBe(previousTo);
        previousTo = bin.to;
      }
      expect(previousTo).toBe(h.max);
      expect(h.bins.reduce((sum, bin) => sum + bin.count, 0)).toBe(prices.length);
      expect(h.maxCount).toBeGreaterThan(0);
    }
  });

  it("no muta la lista de entrada", () => {
    const prices = [90, 60, 120];
    buildPriceHistogram(prices);
    expect(prices).toEqual([90, 60, 120]);
  });
});

describe("describeBin", () => {
  it("formatea el tramo en euros", () => {
    expect(describeBin({ from: 60, to: 80, count: 1 }).replace(/\s/g, " ")).toBe("De 60 € a 80 €");
  });
});

describe("isBinSelected", () => {
  const bin = { from: 60, to: 80, count: 1 };

  it("sin límites todos los tramos están seleccionados", () => {
    expect(isBinSelected(bin, false, null, null)).toBe(true);
  });

  it("solapa con el rango", () => {
    expect(isBinSelected(bin, false, 70, 200)).toBe(true);
    expect(isBinSelected(bin, false, null, 65)).toBe(true);
    expect(isBinSelected(bin, false, 0, 60)).toBe(true);
  });

  it("fuera del rango no está seleccionado", () => {
    expect(isBinSelected(bin, false, 80, 200)).toBe(false); // 80 pertenece al tramo siguiente
    expect(isBinSelected(bin, false, 0, 59.99)).toBe(false);
  });

  it("el último tramo incluye su límite superior", () => {
    expect(isBinSelected(bin, true, 80, null)).toBe(true);
  });

  it("un mínimo mayor que el máximo no selecciona nada", () => {
    expect(isBinSelected(bin, false, 90, 50)).toBe(false);
  });
});
