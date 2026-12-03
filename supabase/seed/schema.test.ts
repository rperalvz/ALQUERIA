import { describe, expect, it } from "vitest";

import { SEED_HOUSES, SEED_USERS } from "./data.mts";
import {
  SeedError,
  findExistingRoleConflict,
  optimizedPhotoName,
  parseCheckEnv,
  parseSeedEnv,
  photoStoragePath,
  planHousePhotos,
  staleObjectPaths,
  toHouseRow,
  validateSeedData,
  type SeedHouse,
} from "./schema.mts";

const HOUSE: SeedHouse = SEED_HOUSES[0];

function withHouse(patch: Partial<SeedHouse>): () => void {
  return () =>
    validateSeedData({
      users: SEED_USERS,
      houses: [{ ...HOUSE, ...patch }, ...SEED_HOUSES.slice(1)],
    });
}

describe("parseSeedEnv", () => {
  const VALID = {
    NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_publishable_abc",
    SUPABASE_SECRET_KEY: "sb_secret_valor-de-prueba",
    SEED_HOST_PASSWORD: "clave-host",
    SEED_GUEST_PASSWORD: "clave-guest",
  };

  it("acepta un entorno completo", () => {
    expect(parseSeedEnv(VALID)).toEqual(VALID);
  });

  it.each([
    "SEED_HOST_PASSWORD",
    "SEED_GUEST_PASSWORD",
    "SUPABASE_SECRET_KEY",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  ])(
    "rechaza %s vacía o ausente",
    (name) => {
      expect(() => parseSeedEnv({ ...VALID, [name]: "" })).toThrow(SeedError);
      expect(() => parseSeedEnv({ ...VALID, [name]: "   " })).toThrow(
        new RegExp(`${name}: falta la variable`),
      );
      expect(() => parseSeedEnv({ ...VALID, [name]: undefined })).toThrow(
        new RegExp(`${name}: falta la variable`),
      );
    },
  );

  it("rechaza contraseñas de menos de 6 caracteres", () => {
    expect(() => parseSeedEnv({ ...VALID, SEED_HOST_PASSWORD: "12345" })).toThrow(
      /SEED_HOST_PASSWORD: debe tener al menos 6 caracteres/,
    );
  });

  it("rechaza la clave pública en lugar de la secreta", () => {
    expect(() =>
      parseSeedEnv({ ...VALID, SUPABASE_SECRET_KEY: "sb_publishable_abc" }),
    ).toThrow(/SUPABASE_SECRET_KEY: es la clave pública/);
  });

  it("rechaza una URL no válida", () => {
    expect(() => parseSeedEnv({ ...VALID, NEXT_PUBLIC_SUPABASE_URL: "no-url" })).toThrow(
      /NEXT_PUBLIC_SUPABASE_URL: debe ser una URL válida/,
    );
  });

  it("no incluye los valores de los secretos en el mensaje de error", () => {
    let message = "";
    try {
      parseSeedEnv({ ...VALID, SEED_GUEST_PASSWORD: "" });
    } catch (error) {
      message = error instanceof Error ? error.message : "";
    }
    expect(message).toContain("SEED_GUEST_PASSWORD");
    expect(message).not.toContain(VALID.SUPABASE_SECRET_KEY);
    expect(message).not.toContain(VALID.SEED_HOST_PASSWORD);
    expect(message).toContain(".env.example");
  });
});

describe("parseCheckEnv", () => {
  const VALID = {
    NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_publishable_abc",
    SEED_HOST_PASSWORD: "clave-host",
    SEED_GUEST_PASSWORD: "clave-guest",
  };

  it("acepta un entorno completo sin la clave secreta", () => {
    expect(parseCheckEnv(VALID)).toEqual(VALID);
  });

  it.each(["NEXT_PUBLIC_SUPABASE_ANON_KEY", "SEED_HOST_PASSWORD", "SEED_GUEST_PASSWORD"])(
    "rechaza %s vacía",
    (name) => {
      expect(() => parseCheckEnv({ ...VALID, [name]: "" })).toThrow(
        new RegExp(`${name}: falta la variable`),
      );
    },
  );
});

describe("validateSeedData", () => {
  it("acepta los datos del seed", () => {
    expect(() => validateSeedData({ users: SEED_USERS, houses: SEED_HOUSES })).not.toThrow();
  });

  it.each([0, -10])("rechaza un precio por noche de %s (H-02)", (pricePerNight) => {
    expect(withHouse({ pricePerNight })).toThrow(/mayor que 0 \(H-02\)/);
  });

  it("rechaza max_guests < 1 (H-02)", () => {
    expect(withHouse({ maxGuests: 0, bedrooms: 1 })).toThrow(/max_guests debe ser al menos 1/);
  });

  it("rechaza bedrooms < 1 (H-02)", () => {
    expect(withHouse({ bedrooms: 0 })).toThrow(/bedrooms debe ser al menos 1/);
  });

  it("rechaza capacidades no enteras", () => {
    expect(withHouse({ maxGuests: 2.5 })).toThrow(SeedError);
  });

  it("rechaza precios con más de dos decimales (numeric(10, 2))", () => {
    expect(withHouse({ pricePerNight: 10.555 })).toThrow(/dos decimales/);
  });

  it("rechaza títulos y provincias vacíos", () => {
    expect(withHouse({ title: "  " })).toThrow(/title: no puede estar vacío/);
    expect(withHouse({ province: "" })).toThrow(/province: no puede estar vacío/);
  });

  it.each([1, 5])("rechaza una casa con %i fotos (deben ser 2–4)", (count) => {
    const photos = Array.from({ length: count }, (_, n) => `${HOUSE.slug}-${n}.webp`);
    expect(withHouse({ photos })).toThrow(SeedError);
  });

  it("rechaza IDs de casa repetidos", () => {
    expect(withHouse({ id: SEED_HOUSES[1].id })).toThrow(/houses \(id\): valor repetido/);
  });

  it("rechaza fotos compartidas entre casas", () => {
    expect(withHouse({ photos: SEED_HOUSES[1].photos })).toThrow(
      /houses \(photos\): valor repetido/,
    );
  });

  it("rechaza menos de 8 o más de 10 casas", () => {
    expect(() =>
      validateSeedData({ users: SEED_USERS, houses: SEED_HOUSES.slice(0, 7) }),
    ).toThrow(SeedError);
    const extra = Array.from({ length: 11 }, (_, index) => ({
      ...HOUSE,
      id: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
      slug: `casa-${index}`,
      photos: [`casa-${index}-0.webp`, `casa-${index}-1.webp`],
    }));
    expect(() => validateSeedData({ users: SEED_USERS, houses: extra })).toThrow(SeedError);
  });

  it("exige exactamente un host y un guest", () => {
    expect(() =>
      validateSeedData({ users: [SEED_USERS[0], SEED_USERS[0]], houses: SEED_HOUSES }),
    ).toThrow(/un host y un guest/);
  });
});

describe("rutas y filas", () => {
  it("la ruta en Storage es <house_id>/<n>.webp", () => {
    expect(photoStoragePath(HOUSE.id, 2)).toBe(`${HOUSE.id}/2.webp`);
  });

  it("planHousePhotos numera desde 0 y la ruta coincide con position", () => {
    const plans = planHousePhotos(HOUSE);
    expect(plans.map((plan) => plan.row.position)).toEqual(
      HOUSE.photos.map((_, index) => index),
    );
    for (const plan of plans) {
      expect(plan.row).toEqual({
        house_id: HOUSE.id,
        path: `${HOUSE.id}/${plan.row.position}.webp`,
        position: plan.row.position,
      });
    }
  });

  it("toHouseRow usa los nombres de columna y el host indicado", () => {
    expect(toHouseRow(HOUSE, "host-id")).toEqual({
      id: HOUSE.id,
      host_id: "host-id",
      title: HOUSE.title,
      description: HOUSE.description,
      province: HOUSE.province,
      price_per_night: HOUSE.pricePerNight,
      max_guests: HOUSE.maxGuests,
      bedrooms: HOUSE.bedrooms,
      pets_allowed: HOUSE.petsAllowed,
      has_pool: HOUSE.hasPool,
      has_wifi: HOUSE.hasWifi,
    });
  });

  it("staleObjectPaths devuelve solo los objetos que sobran", () => {
    const plans = planHousePhotos({ ...HOUSE, photos: ["a-0.webp", "a-1.webp"] });
    expect(
      staleObjectPaths(HOUSE.id, ["0.webp", "1.webp", "2.webp", "3.webp"], plans),
    ).toEqual([`${HOUSE.id}/2.webp`, `${HOUSE.id}/3.webp`]);
    expect(staleObjectPaths(HOUSE.id, ["0.webp", "1.webp"], plans)).toEqual([]);
  });

  it.each([
    ["baztan-0.jpg", "baztan-0.webp"],
    ["valle-del-pas-2.JPEG", "valle-del-pas-2.webp"],
    ["guadix-1.png", "guadix-1.webp"],
    ["Baztan-0.jpg", null],
    ["baztan.jpg", null],
    ["baztan-0.gif", null],
    ["../baztan-0.jpg", null],
  ])("optimizedPhotoName(%s) = %s", (input, expected) => {
    expect(optimizedPhotoName(input)).toBe(expected);
  });
});

describe("findExistingRoleConflict", () => {
  const host = SEED_USERS[0];

  it("permite reutilizar un usuario con el mismo rol", () => {
    expect(findExistingRoleConflict({ role: host.role }, host)).toBeNull();
  });

  it("rechaza un usuario con otro rol, sin modificar nada", () => {
    const otherRole = host.role === "host" ? "guest" : "host";
    expect(findExistingRoleConflict({ role: otherRole }, host)).toContain(
      `ya existe con rol "${otherRole}"`,
    );
  });

  it("rechaza un usuario sin rol en sus metadatos", () => {
    expect(findExistingRoleConflict({}, host)).toContain("rol desconocido");
    expect(findExistingRoleConflict(undefined, host)).toContain("rol desconocido");
  });
});
