import { describe, expect, it } from "vitest";

import { isValidHouseId, parseHouseDetailRow, sortPhotoPaths } from "@/lib/houses/detail";

const ID = "f6eb4baa-d138-4540-823c-19956308bd60";

const row = {
  id: ID,
  host_id: "a1b2c3d4-0000-4000-8000-000000000001",
  title: "Casa del Olivo",
  description: "Una casa tranquila.",
  province: "Teruel",
  price_per_night: "95.50",
  max_guests: 6,
  bedrooms: 3,
  pets_allowed: true,
  has_pool: false,
  has_wifi: true,
  house_photos: [
    { path: `${ID}/2.webp`, position: 2 },
    { path: `${ID}/0.webp`, position: 0 },
    { path: `${ID}/1.webp`, position: 1 },
  ],
};

describe("isValidHouseId", () => {
  it("acepta un UUID", () => {
    expect(isValidHouseId(ID)).toBe(true);
    expect(isValidHouseId(ID.toUpperCase())).toBe(true);
  });

  it.each(["abc", "", "123", `${ID}x`, ID.slice(1), "../etc/passwd", `${ID}?x=1`])(
    "rechaza %j",
    (value) => {
      expect(isValidHouseId(value)).toBe(false);
    },
  );
});

describe("sortPhotoPaths", () => {
  it("ordena por position ascendente", () => {
    expect(sortPhotoPaths(row.house_photos)).toEqual([
      `${ID}/0.webp`,
      `${ID}/1.webp`,
      `${ID}/2.webp`,
    ]);
  });

  it("desempata por ruta y no modifica la entrada", () => {
    const input = [
      { path: "b.webp", position: 1 },
      { path: "a.webp", position: 1 },
    ];
    expect(sortPhotoPaths(input)).toEqual(["a.webp", "b.webp"]);
    expect(input[0]?.path).toBe("b.webp");
  });

  it("sin fotos devuelve una lista vacía", () => {
    expect(sortPhotoPaths([])).toEqual([]);
  });
});

describe("parseHouseDetailRow", () => {
  it("convierte la fila en una casa con las fotos ordenadas", () => {
    expect(parseHouseDetailRow(row)).toEqual({
      id: ID,
      hostId: row.host_id,
      title: "Casa del Olivo",
      description: "Una casa tranquila.",
      province: "Teruel",
      pricePerNight: 95.5,
      maxGuests: 6,
      bedrooms: 3,
      petsAllowed: true,
      hasPool: false,
      hasWifi: true,
      photoPaths: [`${ID}/0.webp`, `${ID}/1.webp`, `${ID}/2.webp`],
    });
  });

  it("admite una casa sin fotos y sin descripción", () => {
    const house = parseHouseDetailRow({ ...row, description: "", house_photos: [] });
    expect(house?.photoPaths).toEqual([]);
    expect(house?.description).toBe("");
  });

  it("devuelve null con filas malformadas", () => {
    expect(parseHouseDetailRow(null)).toBeNull();
    expect(parseHouseDetailRow("casa")).toBeNull();
    expect(parseHouseDetailRow({ ...row, title: undefined })).toBeNull();
    expect(parseHouseDetailRow({ ...row, max_guests: "6" })).toBeNull();
    expect(parseHouseDetailRow({ ...row, has_pool: "no" })).toBeNull();
    expect(parseHouseDetailRow({ ...row, price_per_night: "caro" })).toBeNull();
    expect(parseHouseDetailRow({ ...row, house_photos: null })).toBeNull();
    expect(parseHouseDetailRow({ ...row, house_photos: [{ path: "", position: 0 }] })).toBeNull();
    expect(parseHouseDetailRow({ ...row, house_photos: [{ path: "a.webp" }] })).toBeNull();
  });
});
