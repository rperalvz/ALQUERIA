import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { DeleteHouseView } from "@/components/host-panel/delete-house";
import { DELETE_MESSAGES } from "@/lib/houses/delete";
import type { DeletableHouseResult } from "@/lib/houses/delete-queries";

const HOUSE_ID = "a1000000-0000-0000-0000-000000000001";

function render(result: DeletableHouseResult) {
  return renderToStaticMarkup(<DeleteHouseView result={result} />);
}

const free: DeletableHouseResult = {
  status: "ok",
  house: { id: HOUSE_ID, title: "Casa del Olivo", hasBookings: false },
};

describe("DeleteHouseView", () => {
  describe("casa sin reservas", () => {
    const html = render(free);

    it("muestra el título y advierte de que es definitivo y de que se borran fotos y valoraciones", () => {
      expect(html).toContain("«<span class=\"font-medium\">Casa del Olivo</span>»");
      expect(html).toMatch(/role="alert"[^>]*>.*definitiva y no se puede deshacer/);
      expect(html).toContain("se borrarán también sus fotos y sus valoraciones");
    });

    it("es un formulario con el id en un campo oculto y el botón «Eliminar definitivamente»", () => {
      expect(html).toContain("<form");
      expect(html.match(/type="hidden"/g)).toHaveLength(1);
      expect(html).toMatch(new RegExp(`<input type="hidden" name="houseId" value="${HOUSE_ID}"`));
      expect(html).toMatch(/<button[^>]*type="submit"[^>]*>Eliminar definitivamente<\/button>/);
    });

    it("«Cancelar» vuelve al panel y no hay JavaScript de confirmación", () => {
      expect(html).toMatch(/<a [^>]*href="\/anfitrion"[^>]*>Cancelar<\/a>/);
      expect(html).not.toContain("confirm(");
      expect(html).not.toContain("onclick");
    });

    it("no muestra errores al empezar", () => {
      expect(html).not.toContain(DELETE_MESSAGES.hasBookings);
      expect(html.match(/role="alert"/g)).toHaveLength(1);
    });
  });

  describe("casa con reservas", () => {
    const html = render({
      status: "ok",
      house: { id: HOUSE_ID, title: "Casa del Olivo", hasBookings: true },
    });

    it("explica por qué no se puede eliminar", () => {
      expect(html).toContain(DELETE_MESSAGES.hasBookings);
      expect(html).toContain("también las canceladas");
      expect(html).toContain("Casa del Olivo");
    });

    it("no muestra el botón ni el formulario y ofrece volver al panel", () => {
      expect(html).not.toContain("<form");
      expect(html).not.toContain("<button");
      expect(html).not.toContain("Eliminar definitivamente");
      expect(html).toMatch(/<a [^>]*href="\/anfitrion"[^>]*>Volver al panel<\/a>/);
    });
  });

  it("casa ajena o inexistente: aviso «no encontrada» sin formulario", () => {
    const html = render({ status: "not_found" });
    expect(html).toContain(DELETE_MESSAGES.houseNotFound);
    expect(html).not.toContain("<form");
    expect(html).toMatch(/<a [^>]*href="\/anfitrion"[^>]*>Volver al panel<\/a>/);
  });

  it("error de carga: alerta, sin formulario", () => {
    const html = render({ status: "error" });
    expect(html).toMatch(/role="alert"[^>]*>No hemos podido cargar la casa/);
    expect(html).not.toContain("<form");
  });
});
