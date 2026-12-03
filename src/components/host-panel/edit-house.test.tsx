import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { EditHouseView } from "@/components/host-panel/edit-house";
import type { EditableHouse, EditableHouseResult } from "@/lib/houses/edit-queries";
import { EDIT_MESSAGES } from "@/lib/houses/publish-errors";
import { PROVINCES } from "@/lib/houses/provinces";

const HOUSE_ID = "a1000000-0000-0000-0000-000000000001";

const house: EditableHouse = {
  id: HOUSE_ID,
  title: "Casa del Olivo",
  description: "Tranquila & luminosa",
  province: "Teruel",
  pricePerNight: 85.5,
  maxGuests: 4,
  bedrooms: 2,
  petsAllowed: true,
  hasPool: false,
  hasWifi: true,
};

function render(result: EditableHouseResult) {
  return renderToStaticMarkup(<EditHouseView result={result} />);
}

describe("EditHouseView", () => {
  const html = render({ status: "ok", house });

  it("tiene los mismos campos que publicar, cada uno con su label", () => {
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
    for (const name of ["petsAllowed", "hasPool", "hasWifi"]) {
      expect(html).toMatch(new RegExp(`<input[^>]*type="checkbox"[^>]* name="${name}"`));
    }
    expect(html.match(/<option /g)).toHaveLength(PROVINCES.length + 1);
  });

  it("precarga los valores actuales", () => {
    expect(html).toMatch(/<input[^>]* name="title"[^>]* value="Casa del Olivo"/);
    expect(html).toContain(">Tranquila &amp; luminosa</textarea>");
    expect(html).toContain('<option value="Teruel" selected="">Teruel</option>');
    expect(html).toMatch(/<input[^>]* name="pricePerNight"[^>]* value="85,50"/);
    expect(html).toMatch(/<input[^>]* name="maxGuests"[^>]* value="4"/);
    expect(html).toMatch(/<input[^>]* name="bedrooms"[^>]* value="2"/);
    expect(html).toMatch(/<input[^>]* name="petsAllowed"[^>]* checked=""/);
    expect(html).not.toMatch(/<input[^>]* name="hasPool"[^>]* checked=""/);
    expect(html).toMatch(/<input[^>]* name="hasWifi"[^>]* checked=""/);
  });

  it("el único campo oculto es el id de la casa (nunca host_id ni created_at)", () => {
    expect(html.match(/type="hidden"/g)).toHaveLength(1);
    expect(html).toMatch(new RegExp(`<input type="hidden" name="houseId" value="${HOUSE_ID}"`));
    expect(html).not.toContain("host_id");
    expect(html).not.toContain("hostId");
    expect(html).not.toContain("created_at");
  });

  it("avisa de que precio y capacidad solo afectan a las reservas nuevas", () => {
    expect(html).toContain("solo afecta a las reservas nuevas");
    expect(html).toContain("las reservas que ya existen conservan el precio total");
  });

  it("es un formulario con botón de guardar y vuelta al panel, sin errores al empezar", () => {
    expect(html).toContain("<form");
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*>Guardar cambios<\/button>/);
    expect(html).toMatch(/<a [^>]*href="\/anfitrion"[^>]*>Cancelar<\/a>/);
    expect(html).not.toContain('role="alert"');
    expect(html).not.toContain("aria-invalid");
  });

  it("enlaza a las fotos y a la ficha de la casa", () => {
    expect(html).toMatch(
      new RegExp(`<a [^>]*href="/anfitrion/casas/${HOUSE_ID}/fotos"[^>]*>Gestionar las fotos</a>`),
    );
    expect(html).toMatch(new RegExp(`<a [^>]*href="/casas/${HOUSE_ID}"[^>]*>Ver la ficha de la casa</a>`));
  });

  it("enlaza a la confirmación de eliminar la casa", () => {
    expect(html).toMatch(
      new RegExp(`<a [^>]*href="/anfitrion/casas/${HOUSE_ID}/eliminar"[^>]*>Eliminar esta casa</a>`),
    );
  });

  it("casa ajena o inexistente: aviso claro sin formulario", () => {
    const notFound = render({ status: "not_found" });
    expect(notFound).toContain(EDIT_MESSAGES.houseNotFound);
    expect(notFound).not.toContain("<form");
    expect(notFound).toMatch(/<a [^>]*href="\/anfitrion"[^>]*>Volver al panel<\/a>/);
  });

  it("error de carga: alerta, sin formulario", () => {
    const failed = render({ status: "error" });
    expect(failed).toMatch(/role="alert"[^>]*>No hemos podido cargar la casa/);
    expect(failed).not.toContain("<form");
  });
});
