import { describe, expect, it } from "vitest";

import {
  buildPhotoUrl,
  formatPrice,
  parseHouseRows,
  parseUnavailableIds,
  pickMainPhotoPath,
} from "@/lib/catalog/houses";

const row = {
  id: "h1",
  title: "Casa del Olivo",
  province: "Teruel",
  price_per_night: 95,
  max_guests: 6,
  bedrooms: 3,
  pets_allowed: true,
  has_pool: false,
  has_wifi: true,
  house_photos: [
    { path: "h1/1.webp", position: 1 },
    { path: "h1/0.webp", position: 0 },
  ],
};

describe("pickMainPhotoPath", () => {
  it("elige la foto con la position más baja", () => {
    expect(pickMainPhotoPath(row.house_photos)).toBe("h1/0.webp");
  });

  it("devuelve null si la casa no tiene fotos", () => {
    expect(pickMainPhotoPath([])).toBeNull();
  });
});

describe("parseHouseRows", () => {
  it("convierte las filas en casas del catálogo", () => {
    expect(parseHouseRows([row])).toEqual([
      {
        id: "h1",
        title: "Casa del Olivo",
        province: "Teruel",
        pricePerNight: 95,
        maxGuests: 6,
        bedrooms: 3,
        petsAllowed: true,
        hasPool: false,
        hasWifi: true,
        mainPhotoPath: "h1/0.webp",
      },
    ]);
  });

  it("una casa sin fotos tiene mainPhotoPath null (placeholder)", () => {
    expect(parseHouseRows([{ ...row, house_photos: [] }])?.[0]?.mainPhotoPath).toBeNull();
  });

  it("acepta el precio como texto numérico", () => {
    expect(parseHouseRows([{ ...row, price_per_night: "85.50" }])?.[0]?.pricePerNight).toBe(85.5);
  });

  it("devuelve null si el formato no es el esperado", () => {
    expect(parseHouseRows(null)).toBeNull();
    expect(parseHouseRows([{ ...row, max_guests: "muchos" }])).toBeNull();
    expect(parseHouseRows([{ id: "h1" }])).toBeNull();
  });

  it("acepta una lista vacía", () => {
    expect(parseHouseRows([])).toEqual([]);
  });
});

describe("buildPhotoUrl", () => {
  it("construye la URL pública del bucket house-photos", () => {
    expect(buildPhotoUrl("https://abc.supabase.co", "h1/0.webp")).toBe(
      "https://abc.supabase.co/storage/v1/object/public/house-photos/h1/0.webp",
    );
  });

  it("tolera la barra final y codifica los segmentos", () => {
    expect(buildPhotoUrl("https://abc.supabase.co/", "h 1/a b.webp")).toBe(
      "https://abc.supabase.co/storage/v1/object/public/house-photos/h%201/a%20b.webp",
    );
  });
});

describe("parseUnavailableIds", () => {
  it("convierte la respuesta del RPC en un conjunto de ids", () => {
    expect(parseUnavailableIds(["a", "b"])).toEqual(new Set(["a", "b"]));
    expect(parseUnavailableIds([])).toEqual(new Set());
  });

  it("devuelve null si la respuesta no es una lista de ids", () => {
    expect(parseUnavailableIds(null)).toBeNull();
    expect(parseUnavailableIds([{ house_id: "a" }])).toBeNull();
  });
});

describe("formatPrice", () => {
  it("formatea en euros, con decimales solo si hacen falta", () => {
    expect(formatPrice(85).replace(/\s/g, " ")).toBe("85 €");
    expect(formatPrice(85.5).replace(/\s/g, " ")).toBe("85,50 €");
  });
});
