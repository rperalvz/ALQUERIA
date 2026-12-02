import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { DateRangeFields } from "@/components/dates/date-range-fields";

const TODAY = "2027-01-10";
const checkIn = { id: "in", name: "check_in", label: "Entrada" };
const checkOut = { id: "out", name: "check_out", label: "Salida" };

/** Etiqueta `<input>` completa del campo con ese id. */
function inputTag(html: string, id: string): string {
  const match = new RegExp(`<input[^>]*id="${id}"[^>]*>`).exec(html);
  if (match === null) {
    throw new Error(`no se encuentra el input ${id}`);
  }
  return match[0];
}

// Lo que se renderiza en el servidor es lo que funciona sin JavaScript.
describe("DateRangeFields (HTML del servidor)", () => {
  it("sin fechas: entrada desde hoy y salida desde mañana", () => {
    const html = renderToStaticMarkup(
      <DateRangeFields today={TODAY} checkIn={checkIn} checkOut={checkOut} />,
    );
    const input = inputTag(html, "in");
    const output = inputTag(html, "out");
    expect(input).toContain('name="check_in"');
    expect(input).toContain('type="date"');
    expect(input).toContain(`min="${TODAY}"`);
    expect(output).toContain('name="check_out"');
    expect(output).toContain('min="2027-01-11"');
    expect(output).not.toContain("max=");
    expect(html).toContain('<label for="in"');
    expect(html).toContain('<label for="out"');
  });

  it("con entrada inicial: la salida empieza el día siguiente y respeta el máximo de noches", () => {
    const html = renderToStaticMarkup(
      <DateRangeFields
        today={TODAY}
        checkIn={checkIn}
        checkOut={checkOut}
        defaultCheckIn="2027-12-31"
        defaultCheckOut="2028-01-03"
        maxNights={30}
      />,
    );
    expect(inputTag(html, "in")).toContain('value="2027-12-31"');
    const output = inputTag(html, "out");
    expect(output).toContain('value="2028-01-03"');
    expect(output).toContain('min="2028-01-01"');
    expect(output).toContain('max="2028-01-30"');
  });

  it("asocia los errores a su campo", () => {
    const html = renderToStaticMarkup(
      <DateRangeFields
        today={TODAY}
        checkIn={checkIn}
        checkOut={{ ...checkOut, error: "La salida debe ser posterior." }}
        required
      />,
    );
    const output = inputTag(html, "out");
    expect(output).toContain('aria-invalid="true"');
    expect(output).toContain('aria-describedby="out-error"');
    expect(output).toContain("required");
    expect(html).toContain('<p id="out-error"');
    expect(inputTag(html, "in")).not.toContain("aria-invalid");
  });
});
