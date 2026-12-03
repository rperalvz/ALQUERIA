import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { HousePhotosView } from "@/components/host-panel/house-photos";
import type { HousePhotosData, HousePhotosResult } from "@/lib/houses/photo-queries";

const HOUSE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SUPABASE = "https://proyecto.supabase.co";

function house(count: number): HousePhotosData {
  return {
    id: HOUSE,
    title: "Casa del Olivo",
    photos: Array.from({ length: count }, (_, position) => ({
      id: `bbbbbbbb-bbbb-4bbb-8bbb-${String(position).padStart(12, "0")}`,
      path: `${HOUSE}/${position}.webp`,
      position,
    })),
  };
}

function render(result: HousePhotosResult, deletedNotice: "ok" | "huerfana" | null = null) {
  return renderToStaticMarkup(
    <HousePhotosView result={result} supabaseUrl={SUPABASE} deletedNotice={deletedNotice} />,
  );
}

describe("HousePhotosView", () => {
  it("enlaza a la edición de la casa", () => {
    expect(render({ status: "ok", house: house(1) })).toMatch(
      new RegExp(`<a [^>]*href="/anfitrion/casas/${HOUSE}/editar"[^>]*>Editar los datos de la casa</a>`),
    );
  });

  it("lista las fotos en orden con la portada marcada solo en la primera", () => {
    const html = render({ status: "ok", house: house(3) });

    expect(html).toContain("3 de 10 fotos.");
    expect(html.match(/<li /g)).toHaveLength(3);
    expect(html.match(/Portada/g)).toHaveLength(1);
    expect(html.indexOf("Foto 1")).toBeLessThan(html.indexOf("Portada"));
    expect(html.indexOf("Portada")).toBeLessThan(html.indexOf("Foto 2"));
    expect(html).toContain(encodeURIComponent(`${HOUSE}`));
    expect(html).toContain("/storage/v1/object/public/house-photos/");
  });

  it("cada foto tiene su botón de borrar con confirmación y los ids de la casa y de la foto", () => {
    const html = render({ status: "ok", house: house(2) });

    expect(html.match(/<details/g)).toHaveLength(2);
    expect(html.match(/Sí, borrar/g)).toHaveLength(2);
    expect(html).toContain(`name="houseId" value="${HOUSE}"`);
    expect(html).toContain('name="photoId" value="bbbbbbbb-bbbb-4bbb-8bbb-000000000001"');
    expect(html).toContain("No se puede deshacer");
  });

  it("sin JavaScript no hay control de subida: se explica en un noscript", () => {
    const html = render({ status: "ok", house: house(1) });

    expect(html).toContain("<noscript>");
    expect(html).toContain("hace falta tener JavaScript activado");
    expect(html).not.toContain('type="file"');
  });

  it("sin fotos explica la imagen genérica y no muestra lista", () => {
    const html = render({ status: "ok", house: house(0) });
    expect(html).toContain("0 de 10 fotos.");
    expect(html).toContain("imagen genérica");
    expect(html).not.toContain("<ol");
  });

  it("con 10 fotos no ofrece subir más y lo explica", () => {
    const html = render({ status: "ok", house: house(10) });
    expect(html).toContain("10 de 10 fotos.");
    expect(html).toContain("que es el máximo");
    expect(html).not.toContain("<noscript>");
    expect(html.match(/<details/g)).toHaveLength(10);
  });

  it("enlaza a la ficha de la casa", () => {
    expect(render({ status: "ok", house: house(1) })).toMatch(new RegExp(`href="/casas/${HOUSE}"`));
  });

  it("avisa del borrado, y si el archivo quedó huérfano lo dice", () => {
    expect(render({ status: "ok", house: house(1) }, "ok")).toContain("La foto se ha borrado.");
    const orphan = render({ status: "ok", house: house(1) }, "huerfana");
    expect(orphan).toContain("queda sin usar");
    expect(render({ status: "ok", house: house(1) })).not.toContain("se ha borrado");
  });

  it("casa ajena o inexistente: aviso claro y enlace al panel, sin fotos ni controles", () => {
    const html = render({ status: "not_found" });
    expect(html).toContain("No hemos encontrado esa casa entre las tuyas");
    expect(html).toContain('href="/anfitrion"');
    expect(html).not.toContain("<details");
  });

  it("error de carga: alerta, sin lista vacía engañosa", () => {
    const html = render({ status: "error" });
    expect(html).toMatch(/role="alert"[^>]*>No hemos podido cargar las fotos/);
    expect(html).not.toContain("aún no tiene fotos");
  });
});
