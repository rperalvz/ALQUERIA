import { describe, expect, it } from "vitest";

import { MAX_PHOTOS_PER_HOUSE } from "@/lib/houses/photo-limits";
import { hasPhotoSlot, nextPhotoPosition, remainingPhotoSlots } from "@/lib/houses/photo-position";

describe("nextPhotoPosition", () => {
  it("empieza en 0 si no hay fotos", () => {
    expect(nextPhotoPosition([])).toBe(0);
  });

  it("es una más que la mayor, aunque haya huecos o desorden", () => {
    expect(nextPhotoPosition([0, 1, 2])).toBe(3);
    expect(nextPhotoPosition([3, 0, 7])).toBe(8);
    expect(nextPhotoPosition([5])).toBe(6);
  });

  it("no reutiliza el hueco de una portada borrada (la portada sigue siendo la menor)", () => {
    expect(nextPhotoPosition([1, 2])).toBe(3);
  });
});

describe("límite de fotos", () => {
  it("el máximo es 10", () => {
    expect(MAX_PHOTOS_PER_HOUSE).toBe(10);
  });

  it("hasPhotoSlot: cabe hasta la décima", () => {
    expect(hasPhotoSlot(0)).toBe(true);
    expect(hasPhotoSlot(9)).toBe(true);
    expect(hasPhotoSlot(10)).toBe(false);
    expect(hasPhotoSlot(11)).toBe(false);
  });

  it("remainingPhotoSlots nunca es negativo", () => {
    expect(remainingPhotoSlots(0)).toBe(10);
    expect(remainingPhotoSlots(7)).toBe(3);
    expect(remainingPhotoSlots(10)).toBe(0);
    expect(remainingPhotoSlots(14)).toBe(0);
  });
});
