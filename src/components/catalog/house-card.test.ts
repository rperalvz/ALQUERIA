import { describe, expect, it } from "vitest";

import { houseTags } from "@/components/catalog/house-card";
import type { CatalogHouse } from "@/lib/catalog/houses";

const base: CatalogHouse = {
  id: "h1",
  title: "Casa",
  province: "Teruel",
  pricePerNight: 100,
  maxGuests: 4,
  bedrooms: 2,
  petsAllowed: false,
  hasPool: false,
  hasWifi: false,
  mainPhotoPath: null,
};

describe("houseTags", () => {
  it("sin servicios no hay etiquetas", () => {
    expect(houseTags(base)).toEqual([]);
  });

  it("muestra una etiqueta por servicio", () => {
    expect(houseTags({ ...base, petsAllowed: true, hasPool: true, hasWifi: true })).toEqual([
      "Mascotas",
      "Piscina",
      "Wifi",
    ]);
    expect(houseTags({ ...base, hasWifi: true })).toEqual(["Wifi"]);
  });
});
