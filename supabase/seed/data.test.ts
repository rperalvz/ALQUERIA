import { readFileSync, readdirSync, statSync } from "node:fs";

import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { SEED_GUEST, SEED_HOST, SEED_HOUSES, SEED_USERS } from "./data.mts";
import { PHOTOS_DIR, photoFilePath } from "./files.mts";
import {
  MAX_HOUSES,
  MAX_PHOTO_BYTES,
  MAX_PHOTOS,
  MIN_HOUSES,
  MIN_PHOTOS,
  planHousePhotos,
  validateSeedData,
} from "./schema.mts";

const ALL_PHOTOS = SEED_HOUSES.flatMap((house) => house.photos);

describe("datos del seed", () => {
  it("son válidos según zod (H-02 y límites del esquema)", () => {
    expect(() => validateSeedData({ users: SEED_USERS, houses: SEED_HOUSES })).not.toThrow();
  });

  it(`hay entre ${MIN_HOUSES} y ${MAX_HOUSES} casas con IDs únicos`, () => {
    expect(SEED_HOUSES.length).toBeGreaterThanOrEqual(MIN_HOUSES);
    expect(SEED_HOUSES.length).toBeLessThanOrEqual(MAX_HOUSES);
    expect(new Set(SEED_HOUSES.map((house) => house.id)).size).toBe(SEED_HOUSES.length);
  });

  it("hay un host y un guest con emails de prueba (.test)", () => {
    expect(SEED_HOST.role).toBe("host");
    expect(SEED_GUEST.role).toBe("guest");
    for (const user of SEED_USERS) {
      expect(user.email).toMatch(/@[a-z0-9.-]+\.test$/);
    }
  });

  it("los datos varían para que los filtros de T06 den resultados distintos", () => {
    const provinces = new Set(SEED_HOUSES.map((house) => house.province));
    expect(provinces.size).toBeGreaterThanOrEqual(6);
    for (const flag of ["petsAllowed", "hasPool", "hasWifi"] as const) {
      const values = new Set(SEED_HOUSES.map((house) => house[flag]));
      expect(values, flag).toEqual(new Set([true, false]));
    }
    expect(new Set(SEED_HOUSES.map((house) => house.maxGuests)).size).toBeGreaterThanOrEqual(5);
    expect(new Set(SEED_HOUSES.map((house) => house.pricePerNight)).size).toBe(
      SEED_HOUSES.length,
    );
  });

  it(`cada casa tiene entre ${MIN_PHOTOS} y ${MAX_PHOTOS} fotos con ruta <house_id>/<n>.webp`, () => {
    for (const house of SEED_HOUSES) {
      const plans = planHousePhotos(house);
      expect(plans.length).toBeGreaterThanOrEqual(MIN_PHOTOS);
      expect(plans.length).toBeLessThanOrEqual(MAX_PHOTOS);
      plans.forEach((plan, index) => {
        expect(plan.row.position).toBe(index);
        expect(plan.row.path).toBe(`${house.id}/${index}.webp`);
        expect(plan.row.path).toMatch(/^[0-9a-f-]{36}\/\d+\.webp$/);
      });
    }
  });
});

describe("fotos versionadas", () => {
  it.each(ALL_PHOTOS)("%s existe, es WebP, mide ≤ 1280 px por lado y pesa < 200 KB", async (file) => {
    const path = photoFilePath(file);
    const { size } = statSync(path);
    expect(size).toBeLessThan(MAX_PHOTO_BYTES);
    const header = readFileSync(path).subarray(0, 12);
    expect(header.subarray(0, 4).toString("ascii")).toBe("RIFF");
    expect(header.subarray(8, 12).toString("ascii")).toBe("WEBP");
    const { format, width, height } = await sharp(path).metadata();
    expect(format).toBe("webp");
    expect(Math.max(width, height)).toBeLessThanOrEqual(1280);
  });

  it("no hay fotos sin usar en la carpeta", () => {
    const files = readdirSync(PHOTOS_DIR).filter((file) => file.endsWith(".webp"));
    expect(files.sort()).toEqual([...ALL_PHOTOS].sort());
  });

  it("cada foto tiene una entrada en CREDITS.md con su original, origen y licencia", () => {
    const credits = readFileSync(`${PHOTOS_DIR}CREDITS.md`, "utf8");
    expect(credits).toContain("https://www.pexels.com/license/");
    const rows = credits.split("\n");
    for (const file of ALL_PHOTOS) {
      const matches = rows.filter((row) => row.startsWith(`| ${file} |`));
      expect(matches, file).toHaveLength(1);
      // | archivo | original | autor | origen | licencia | notas |
      const [, original, author, origin, license] = matches[0]
        .split("|")
        .slice(1)
        .map((cell) => cell.trim());
      expect(original, file).toMatch(/^\d{2}\.jpg$/);
      expect(author, file).not.toBe("");
      expect(origin, file).toMatch(/^(Pexels|Unsplash)$/);
      expect(license, file).toBe(`Licencia ${origin}`);
    }
  });
});
