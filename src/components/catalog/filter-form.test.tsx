import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { FilterForm } from "@/components/catalog/filter-form";
import { EMPTY_FILTERS, type CatalogFilters } from "@/lib/catalog/filters";
import { buildPriceHistogram } from "@/lib/catalog/price-histogram";

const TODAY = "2027-01-10";
const histogram = buildPriceHistogram([62, 90, 150, 218]);

function render(
  filters: CatalogFilters = EMPTY_FILTERS,
  options: { histogram?: typeof histogram; error?: boolean } = {},
): string {
  return renderToStaticMarkup(
    <FilterForm
      filters={filters}
      provinces={["Soria", "Teruel"]}
      today={TODAY}
      priceHistogram={options.histogram === undefined ? histogram : options.histogram}
      priceHistogramError={options.error ?? false}
    />,
  );
}

/** Etiqueta `<input>` completa del campo con ese id. */
function inputTag(html: string, id: string): string {
  const match = new RegExp(`<input[^>]*id="${id}"[^>]*>`).exec(html);
  if (match === null) {
    throw new Error(`no se encuentra el input ${id}`);
  }
  return match[0];
}

// Lo que se renderiza en el servidor es lo que funciona sin JavaScript.
describe("FilterForm (HTML del servidor, sin JavaScript)", () => {
  it("es un formulario GET que envía a /", () => {
    const html = render();
    expect(html).toMatch(/<form[^>]*method="get"/);
    expect(html).toMatch(/<form[^>]*action="\/"/);
    expect(html).toContain('type="submit"');
  });

  it("incluye los campos numéricos min_price y max_price, vacíos sin filtro, con su etiqueta", () => {
    const html = render();
    const min = inputTag(html, "filter-min-price");
    const max = inputTag(html, "filter-max-price");
    expect(min).toContain('name="min_price"');
    expect(min).toContain('type="number"');
    expect(min).toContain('value=""');
    expect(max).toContain('name="max_price"');
    expect(max).toContain('type="number"');
    expect(max).toContain('value=""');
    expect(html).toContain('<label for="filter-min-price"');
    expect(html).toContain('<label for="filter-max-price"');
  });

  it("los campos muestran los valores de la URL", () => {
    const html = render({ ...EMPTY_FILTERS, minPrice: 50, maxPrice: 120.5 });
    expect(inputTag(html, "filter-min-price")).toContain('value="50"');
    expect(inputTag(html, "filter-max-price")).toContain('value="120.5"');
  });

  it("se puede indicar solo uno de los dos límites", () => {
    const html = render({ ...EMPTY_FILTERS, maxPrice: 90 });
    expect(inputTag(html, "filter-min-price")).toContain('value=""');
    expect(inputTag(html, "filter-max-price")).toContain('value="90"');
  });

  it("no renderiza los tiradores en el servidor (solo existen con JavaScript)", () => {
    expect(render()).not.toContain('type="range"');
  });

  it("muestra el histograma con una barra por tramo y su alternativa en una tabla", () => {
    const html = render();
    expect(histogram).not.toBeNull();
    expect(html.match(/title="De [^"]*: \d+ casas?"/g)).toHaveLength(histogram?.bins.length ?? -1);
    expect(html).toContain("<details");
    expect(html).toContain("<table");
    expect(html).toContain("Casas por tramo de precio por noche");
  });

  it("resalta solo los tramos dentro del rango elegido", () => {
    const all = render();
    const ranged = render({ ...EMPTY_FILTERS, minPrice: 100, maxPrice: 160 });
    const selected = (html: string) => html.match(/bg-emerald-600/g)?.length ?? 0;
    expect(selected(all)).toBe(histogram?.bins.length);
    expect(selected(ranged)).toBeGreaterThan(0);
    expect(selected(ranged)).toBeLessThan(selected(all));
  });

  it("sin casas no hay histograma, pero los campos siguen ahí", () => {
    const html = render(EMPTY_FILTERS, { histogram: null });
    expect(html).toContain("No hay casas con estos filtros");
    expect(html).not.toContain("<details");
    expect(inputTag(html, "filter-min-price")).toContain('name="min_price"');
    expect(inputTag(html, "filter-max-price")).toContain('name="max_price"');
  });

  it("si no se pudo leer el histograma lo avisa y mantiene los campos", () => {
    const html = render(EMPTY_FILTERS, { histogram: null, error: true });
    expect(html).toContain("No hemos podido cargar el histograma de precios");
    expect(inputTag(html, "filter-max-price")).toContain('name="max_price"');
  });

  it("mantiene el resto de filtros", () => {
    const html = render({ ...EMPTY_FILTERS, guests: 4, pool: true });
    expect(inputTag(html, "filter-guests")).toContain('value="4"');
    expect(html).toContain('name="check_in"');
    expect(html).toContain('name="check_out"');
    expect(html).toMatch(/<select[^>]*name="province"/);
  });
});
