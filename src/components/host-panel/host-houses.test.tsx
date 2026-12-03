import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { HostHousesView } from "@/components/host-panel/host-houses";
import type { DeletedNotice } from "@/lib/houses/delete";
import type { OwnHouse, OwnHousesResult } from "@/lib/houses/host-houses";

const H1 = "a1000000-0000-0000-0000-000000000001";
const H2 = "a1000000-0000-0000-0000-000000000002";
const OTHER = "a1000000-0000-0000-0000-0000000000ff";

const withoutPhotos: OwnHouse = {
  id: H1,
  title: "Casa del Olivo",
  province: "Teruel",
  pricePerNight: 85.5,
  maxGuests: 4,
  bedrooms: 2,
  hasPhotos: false,
};
const withPhotos: OwnHouse = {
  id: H2,
  title: "Masía del Río",
  province: "Girona",
  pricePerNight: 120,
  maxGuests: 1,
  bedrooms: 1,
  hasPhotos: true,
};

function render(
  result: OwnHousesResult,
  publishedId: string | null = null,
  editedId: string | null = null,
  deleted: DeletedNotice | null = null,
) {
  return renderToStaticMarkup(
    <HostHousesView
      result={result}
      publishedId={publishedId}
      editedId={editedId}
      deleted={deleted}
    />,
  );
}

describe("HostHousesView", () => {
  it("lista cada casa con enlace a su ficha, provincia, precio y capacidad", () => {
    const html = render({ status: "ok", houses: [withoutPhotos, withPhotos] });

    expect(html).toMatch(new RegExp(`<h3[^>]*><a [^>]*href="/casas/${H1}"[^>]*>Casa del Olivo</a>`));
    expect(html).toContain("Teruel");
    expect(html).toMatch(/85,50\s€/);
    expect(html).toContain("/ noche");
    expect(html).toContain("Hasta 4 personas · 2 dormitorios");
    expect(html).toContain("Hasta 1 persona · 1 dormitorio");
    expect(html.match(/<article/g)).toHaveLength(2);
  });

  it("marca «Sin fotos» solo en las casas sin fotos", () => {
    const html = render({ status: "ok", houses: [withoutPhotos, withPhotos] });
    expect(html.match(/Sin fotos/g)).toHaveLength(1);
    const [first = "", second = ""] = html.split("<article").slice(1);
    expect(first).toContain("Sin fotos");
    expect(second).not.toContain("Sin fotos");
  });

  it("cada casa enlaza a la gestión de sus fotos", () => {
    const html = render({ status: "ok", houses: [withoutPhotos, withPhotos] });
    for (const id of [H1, H2]) {
      expect(html).toMatch(new RegExp(`<a [^>]*href="/anfitrion/casas/${id}/fotos"[^>]*>Fotos`));
    }
  });

  it("cada casa enlaza a su edición, con el título para lectores de pantalla", () => {
    const html = render({ status: "ok", houses: [withoutPhotos, withPhotos] });
    for (const [id, title] of [
      [H1, "Casa del Olivo"],
      [H2, "Masía del Río"],
    ] as const) {
      expect(html).toMatch(
        new RegExp(
          `<a [^>]*href="/anfitrion/casas/${id}/editar"[^>]*>Editar<span class="sr-only"> ${title}</span></a>`,
        ),
      );
    }
    expect(html.match(/\/editar"/g)).toHaveLength(2);
  });

  it("cada casa enlaza a su eliminación, con el título para lectores de pantalla", () => {
    const html = render({ status: "ok", houses: [withoutPhotos, withPhotos] });
    for (const [id, title] of [
      [H1, "Casa del Olivo"],
      [H2, "Masía del Río"],
    ] as const) {
      expect(html).toMatch(
        new RegExp(
          `<a [^>]*href="/anfitrion/casas/${id}/eliminar"[^>]*>Eliminar<span class="sr-only"> ${title}</span></a>`,
        ),
      );
    }
    expect(html.match(/\/eliminar"/g)).toHaveLength(2);
  });

  it("siempre ofrece publicar una casa", () => {
    const link = /<a [^>]*href="\/anfitrion\/casas\/nueva"[^>]*>Publicar una casa<\/a>/;
    expect(render({ status: "ok", houses: [withPhotos] })).toMatch(link);
    expect(render({ status: "ok", houses: [] })).toMatch(link);
    expect(render({ status: "error" })).toMatch(link);
  });

  it("estado vacío: invita a publicar", () => {
    const html = render({ status: "ok", houses: [] });
    expect(html).toContain("Aún no has publicado ninguna casa");
    expect(html).not.toContain("<article");
    expect(html).not.toContain('role="alert"');
  });

  it("error de carga: alerta, sin lista vacía engañosa", () => {
    const html = render({ status: "error" });
    expect(html).toMatch(/role="alert"[^>]*>No hemos podido cargar tus casas/);
    expect(html).not.toContain("Aún no has publicado");
  });

  describe("aviso de casa publicada", () => {
    it("sale con enlace a la ficha si el id es una casa del anfitrión", () => {
      const html = render({ status: "ok", houses: [withoutPhotos, withPhotos] }, H2);
      expect(html).toMatch(/role="status"[^>]*>Has publicado «Masía del Río»\./);
      expect(html).toMatch(
        new RegExp(`<a [^>]*href="/anfitrion/casas/${H2}/fotos"[^>]*>Añadir fotos</a>`),
      );
      expect(html).toMatch(new RegExp(`<a [^>]*href="/casas/${H2}"[^>]*>Ver la ficha de la casa</a>`));
    });

    it("no sale si el id no es de una casa suya, falta o la carga falló", () => {
      expect(render({ status: "ok", houses: [withoutPhotos] }, OTHER)).not.toContain('role="status"');
      expect(render({ status: "ok", houses: [withoutPhotos] }, null)).not.toContain('role="status"');
      expect(render({ status: "error" }, H1)).not.toContain('role="status"');
    });
  });

  describe("aviso de casa editada", () => {
    const ok: OwnHousesResult = { status: "ok", houses: [withoutPhotos, withPhotos] };

    it("sale con enlace a la ficha si el id es una casa del anfitrión", () => {
      const html = render(ok, null, H1);
      expect(html).toMatch(/role="status"[^>]*>Has guardado los cambios de «Casa del Olivo»\./);
      expect(html).toMatch(new RegExp(`<a [^>]*href="/casas/${H1}"[^>]*>Ver la ficha de la casa</a>`));
      expect(html).not.toContain("Has publicado");
    });

    it("no sale si el id no es de una casa suya, falta o la carga falló", () => {
      expect(render(ok, null, OTHER)).not.toContain('role="status"');
      expect(render(ok, null, null)).not.toContain('role="status"');
      expect(render({ status: "error" }, null, H1)).not.toContain('role="status"');
    });
  });

  describe("aviso de casa eliminada", () => {
    const ok: OwnHousesResult = { status: "ok", houses: [withPhotos] };

    it("sale con el aviso de éxito si el flag es válido", () => {
      const html = render(ok, null, null, "ok");
      expect(html).toMatch(/role="status"[^>]*>Has eliminado la casa\./);
      expect(html).not.toContain("archivos sin usar");
    });

    it("avisa de los archivos sin usar si Storage no pudo borrarlos todos", () => {
      const html = render(ok, null, null, "huerfana");
      expect(html).toContain("Has eliminado la casa.");
      expect(html).toContain("pueden quedar archivos sin usar");
    });

    it("no sale sin flag", () => {
      expect(render(ok)).not.toContain('role="status"');
    });
  });
});
