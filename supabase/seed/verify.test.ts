import { describe, expect, it } from "vitest";

import { SEED_HOUSES } from "./data.mts";
import { planHousePhotos } from "./schema.mts";
import {
  findCatalogProblems,
  findForeignHouseIds,
  findPhotoResponseProblem,
  type CatalogHouse,
} from "./verify.mts";

const HOST_ID = "11111111-1111-4111-8111-111111111111";

function catalogFromSeed(): CatalogHouse[] {
  return SEED_HOUSES.map((house) => ({
    id: house.id,
    host_id: HOST_ID,
    house_photos: planHousePhotos(house).map((plan) => ({
      path: plan.row.path,
      position: plan.row.position,
    })),
  }));
}

describe("findCatalogProblems", () => {
  it("no encuentra problemas si el catálogo coincide con el seed", () => {
    expect(findCatalogProblems(SEED_HOUSES, catalogFromSeed(), HOST_ID)).toEqual([]);
  });

  it("detecta una casa que falta", () => {
    const rows = catalogFromSeed().slice(1);
    expect(findCatalogProblems(SEED_HOUSES, rows, HOST_ID)).toEqual([
      expect.stringContaining("Falta la casa"),
    ]);
  });

  it("detecta casas repetidas e inesperadas", () => {
    const rows = catalogFromSeed();
    const problems = findCatalogProblems(
      SEED_HOUSES,
      [...rows, rows[0], { ...rows[0], id: "otra" }],
      HOST_ID,
    );
    expect(problems).toContainEqual(expect.stringContaining("aparece 2 veces"));
    expect(problems).toContainEqual(expect.stringContaining("Casa inesperada"));
  });

  it("detecta fotos duplicadas (el seed se ejecutó dos veces sin upsert)", () => {
    const rows = catalogFromSeed();
    rows[0] = {
      ...rows[0],
      house_photos: [...rows[0].house_photos, rows[0].house_photos[0]],
    };
    expect(findCatalogProblems(SEED_HOUSES, rows, HOST_ID)).toContainEqual(
      expect.stringContaining("no coinciden con el seed"),
    );
  });

  it("detecta casas con menos de 2 fotos", () => {
    const rows = catalogFromSeed();
    rows[0] = { ...rows[0], house_photos: rows[0].house_photos.slice(0, 1) };
    expect(findCatalogProblems(SEED_HOUSES, rows, HOST_ID)).toContainEqual(
      expect.stringContaining("tiene 1 fotos"),
    );
  });

  it("detecta casas de otro anfitrión", () => {
    expect(findCatalogProblems(SEED_HOUSES, catalogFromSeed(), "otro")).toHaveLength(
      SEED_HOUSES.length,
    );
  });
});

describe("findPhotoResponseProblem", () => {
  const OK = { status: 200, contentType: "image/webp", bytes: 120_000 };

  it("acepta una foto webp optimizada", () => {
    expect(findPhotoResponseProblem("a/0.webp", OK)).toBeNull();
  });

  it("rechaza un estado distinto de 200", () => {
    expect(findPhotoResponseProblem("a/0.webp", { ...OK, status: 404 })).toMatch(/HTTP 404/);
  });

  it("rechaza otro tipo de contenido", () => {
    expect(findPhotoResponseProblem("a/0.webp", { ...OK, contentType: "image/jpeg" })).toMatch(
      /image\/jpeg/,
    );
    expect(findPhotoResponseProblem("a/0.webp", { ...OK, contentType: null })).toMatch(
      /desconocido/,
    );
  });

  it("rechaza fotos de más de 200 KB", () => {
    expect(findPhotoResponseProblem("a/0.webp", { ...OK, bytes: 300 * 1024 })).toMatch(
      /300 KB/,
    );
  });
});

describe("findForeignHouseIds", () => {
  const seedIds = SEED_HOUSES.map((house) => house.id);

  it("no devuelve nada si el catálogo solo tiene casas del seed", () => {
    expect(findForeignHouseIds(SEED_HOUSES, seedIds)).toEqual([]);
  });

  it("devuelve las casas que no son del seed", () => {
    expect(findForeignHouseIds(SEED_HOUSES, [...seedIds, "casa-nueva", "otra"])).toEqual([
      "casa-nueva",
      "otra",
    ]);
  });
});
