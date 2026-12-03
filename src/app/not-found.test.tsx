import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import NotFound, { metadata } from "@/app/not-found";
import HouseNotFound, { metadata as houseMetadata } from "@/app/casas/[id]/not-found";

describe("páginas 404", () => {
  it("la general está en castellano, con <main>, título y enlace al catálogo", () => {
    const html = renderToStaticMarkup(<NotFound />);
    expect(html).toContain("<main");
    expect(html).toContain("Página no encontrada");
    expect(html).toContain('href="/"');
    expect(metadata.title).toBe("Página no encontrada | Alquería");
  });

  it("la de la ficha tiene <main>, título propio y enlace al catálogo", () => {
    const html = renderToStaticMarkup(<HouseNotFound />);
    expect(html).toContain("<main");
    expect(html).toMatch(/<h1[^>]*>Casa no encontrada<\/h1>/);
    expect(html).toContain('href="/"');
    expect(houseMetadata.title).toBe("Casa no encontrada | Alquería");
  });
});
