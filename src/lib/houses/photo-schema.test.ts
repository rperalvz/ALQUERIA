import { describe, expect, it } from "vitest";

import { deletePhotoSchema, registerPhotoSchema } from "@/lib/houses/photo-schema";

const HOUSE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const FILE = "00000000-0000-4000-8000-000000000001";

describe("registerPhotoSchema", () => {
  it("acepta la ruta exacta <houseId>/<uuid>.webp", () => {
    const result = registerPhotoSchema.safeParse({ houseId: HOUSE, path: `${HOUSE}/${FILE}.webp` });
    expect(result.success).toBe(true);
  });

  it("rechaza rutas de otra casa, subcarpetas y datos que no son texto", () => {
    for (const input of [
      { houseId: HOUSE, path: `bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/${FILE}.webp` },
      { houseId: HOUSE, path: `${HOUSE}/x/${FILE}.webp` },
      { houseId: HOUSE, path: 5 },
      { houseId: "no-uuid", path: `${HOUSE}/${FILE}.webp` },
      { houseId: HOUSE },
    ]) {
      expect(registerPhotoSchema.safeParse(input).success).toBe(false);
    }
  });
});

describe("deletePhotoSchema", () => {
  it("exige dos uuid", () => {
    expect(deletePhotoSchema.safeParse({ houseId: HOUSE, photoId: FILE }).success).toBe(true);
    expect(deletePhotoSchema.safeParse({ houseId: HOUSE, photoId: "1" }).success).toBe(false);
    expect(deletePhotoSchema.safeParse({ houseId: HOUSE, photoId: null }).success).toBe(false);
  });
});
