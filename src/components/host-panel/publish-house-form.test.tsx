import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PublishHouseForm } from "@/components/host-panel/publish-house-form";
import { PROVINCES } from "@/lib/houses/provinces";

describe("PublishHouseForm", () => {
  const html = renderToStaticMarkup(<PublishHouseForm />);

  it("tiene todos los campos, cada uno con su label", () => {
    for (const [id, name, label] of [
      ["house-title", "title", "Título"],
      ["house-description", "description", "Descripción"],
      ["house-province", "province", "Provincia"],
      ["house-price", "pricePerNight", "Precio por noche"],
      ["house-max-guests", "maxGuests", "Máximo de huéspedes"],
      ["house-bedrooms", "bedrooms", "Dormitorios"],
    ] as const) {
      expect(html).toMatch(new RegExp(`<label for="${id}"[^>]*>${label}`));
      expect(html).toMatch(new RegExp(`<(input|textarea|select)[^>]* name="${name}"`));
    }
    expect(html).toContain("<textarea");
    for (const name of ["petsAllowed", "hasPool", "hasWifi"]) {
      expect(html).toMatch(new RegExp(`<input[^>]*type="checkbox"[^>]* name="${name}"`));
    }
  });

  it("la provincia es un desplegable con la lista cerrada y no envía host_id", () => {
    expect(html.match(/<option /g)).toHaveLength(PROVINCES.length + 1);
    expect(html).toContain('<option value="Girona">Girona</option>');
    expect(html).not.toContain("host_id");
    expect(html).not.toContain("hostId");
  });

  it("al empezar no muestra errores", () => {
    expect(html).not.toContain('role="alert"');
    expect(html).not.toContain("aria-invalid");
  });
});
