import { describe, expect, it } from "vitest";

import { PHOTO_INPUT_MAX_BYTES, PHOTO_MAX_BYTES } from "@/lib/houses/photo-limits";
import { checkInputFile, computeScaledSize, encodeWithinLimit } from "@/lib/houses/photo-resize";

describe("computeScaledSize", () => {
  it("reduce una foto apaisada a 1280 de ancho conservando la proporción", () => {
    expect(computeScaledSize(4000, 3000)).toEqual({ width: 1280, height: 960 });
  });

  it("reduce una foto vertical a 1280 de alto", () => {
    expect(computeScaledSize(3000, 4000)).toEqual({ width: 960, height: 1280 });
  });

  it("no amplía las imágenes pequeñas", () => {
    expect(computeScaledSize(800, 600)).toEqual({ width: 800, height: 600 });
    expect(computeScaledSize(1280, 1280)).toEqual({ width: 1280, height: 1280 });
  });

  it("el lado mayor nunca pasa del máximo y los lados son enteros >= 1", () => {
    for (const [w, h] of [[1281, 853], [9999, 1], [1, 9999], [5000, 5000], [1333, 777]] as const) {
      const size = computeScaledSize(w, h);
      expect(Math.max(size.width, size.height)).toBeLessThanOrEqual(1280);
      expect(Number.isInteger(size.width) && Number.isInteger(size.height)).toBe(true);
      expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(1);
    }
  });

  it("admite otro máximo y entradas degeneradas", () => {
    expect(computeScaledSize(200, 100, 100)).toEqual({ width: 100, height: 50 });
    expect(computeScaledSize(0, 0)).toEqual({ width: 1, height: 1 });
    expect(computeScaledSize(Number.NaN, 10)).toEqual({ width: 1, height: 1 });
  });
});

describe("checkInputFile", () => {
  it("acepta JPEG, PNG y WebP", () => {
    for (const type of ["image/jpeg", "image/png", "image/webp"]) {
      expect(checkInputFile({ type, size: 1000 })).toBeNull();
    }
  });

  it("rechaza otros tipos, archivos vacíos y demasiado grandes", () => {
    expect(checkInputFile({ type: "image/gif", size: 1000 })).toBe("type");
    expect(checkInputFile({ type: "application/pdf", size: 1000 })).toBe("type");
    expect(checkInputFile({ type: "", size: 1000 })).toBe("type");
    expect(checkInputFile({ type: "image/png", size: 0 })).toBe("empty");
    expect(checkInputFile({ type: "image/png", size: PHOTO_INPUT_MAX_BYTES })).toBeNull();
    expect(checkInputFile({ type: "image/png", size: PHOTO_INPUT_MAX_BYTES + 1 })).toBe("too-big");
  });
});

describe("encodeWithinLimit", () => {
  const blob = (size: number, type = "image/webp") => ({ size, type });

  it("usa la primera calidad (0,8) si ya cabe en 2 MB", async () => {
    const qualities: number[] = [];
    const outcome = await encodeWithinLimit(async (quality) => {
      qualities.push(quality);
      return blob(PHOTO_MAX_BYTES);
    });
    expect(outcome.status).toBe("ok");
    expect(qualities).toEqual([0.8]);
  });

  it("baja la calidad hasta que cabe", async () => {
    const sizes = new Map([[0.8, 3_000_000], [0.7, 2_500_000], [0.6, 2_000_000]]);
    const qualities: number[] = [];
    const outcome = await encodeWithinLimit(async (quality) => {
      qualities.push(quality);
      return blob(sizes.get(quality) ?? 1);
    });
    expect(qualities).toEqual([0.8, 0.7, 0.6]);
    expect(outcome).toEqual({ status: "ok", blob: blob(2_000_000) });
  });

  it("si ni con la calidad más baja cabe, es too-big", async () => {
    const outcome = await encodeWithinLimit(async () => blob(PHOTO_MAX_BYTES + 1));
    expect(outcome).toEqual({ status: "error", reason: "too-big" });
  });

  it("si el navegador no codifica WebP (null o PNG) es unsupported", async () => {
    expect(await encodeWithinLimit(async () => null)).toEqual({ status: "error", reason: "unsupported" });
    expect(await encodeWithinLimit(async () => blob(10, "image/png"))).toEqual({
      status: "error",
      reason: "unsupported",
    });
  });
});
