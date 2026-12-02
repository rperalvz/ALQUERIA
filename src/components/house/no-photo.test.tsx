import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { HouseCard } from "@/components/catalog/house-card";
import { NoPhoto } from "@/components/house/no-photo";
import type { CatalogHouse } from "@/lib/catalog/houses";

const house: CatalogHouse = {
  id: "a1000000-0000-0000-0000-000000000001",
  title: "Casa del Olivo",
  province: "Teruel",
  pricePerNight: 100,
  maxGuests: 4,
  bedrooms: 2,
  petsAllowed: false,
  hasPool: false,
  hasWifi: false,
  mainPhotoPath: null,
};

describe("NoPhoto", () => {
  it("con etiqueta es una imagen accesible", () => {
    const html = renderToStaticMarkup(<NoPhoto label="Casa: sin fotos" />);
    expect(html).toMatch(/^<svg[^>]*role="img"[^>]*aria-label="Casa: sin fotos"/);
    expect(html).not.toContain("aria-hidden");
  });

  it("sin etiqueta es decorativa", () => {
    const html = renderToStaticMarkup(<NoPhoto />);
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain('role="img"');
  });
});

describe("HouseCard sin fotos", () => {
  it("muestra la imagen genérica con su texto alternativo, no un <img> ni texto suelto", () => {
    const html = renderToStaticMarkup(<HouseCard house={house} supabaseUrl="https://example.supabase.co" />);
    expect(html).toMatch(/<svg[^>]*role="img"[^>]*aria-label="Casa del Olivo: sin fotos"/);
    expect(html).not.toContain("<img");
    expect(html).not.toContain(">Sin foto<");
  });

  it("con foto principal usa la foto, no la imagen genérica", () => {
    const html = renderToStaticMarkup(
      <HouseCard house={{ ...house, mainPhotoPath: "a1/0.webp" }} supabaseUrl="https://example.supabase.co" />,
    );
    expect(html).toContain("<img");
    expect(html).not.toContain("<svg");
  });
});
