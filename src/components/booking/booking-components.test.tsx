import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { BookingConfirmation } from "@/components/booking/booking-confirmation";
import { BookingNotice } from "@/components/booking/booking-notice";
import { PricePreview } from "@/components/booking/price-preview";

const HOUSE_ID = "f6eb4baa-d138-4540-823c-19956308bd60";

describe("BookingNotice", () => {
  it("visitante: enlaza a login volviendo a la ficha, y a registro; sin formulario", () => {
    const html = renderToStaticMarkup(<BookingNotice access="anonymous" houseId={HOUSE_ID} />);
    expect(html).toContain(`href="/login?next=${encodeURIComponent(`/casas/${HOUSE_ID}`)}"`);
    expect(html).toContain(`href="/registro?next=${encodeURIComponent(`/casas/${HOUSE_ID}`)}"`);
    expect(html).not.toContain("<form");
  });

  it("anfitrión: aviso de que no puede reservar (R-06)", () => {
    const html = renderToStaticMarkup(<BookingNotice access="host" houseId={HOUSE_ID} />);
    expect(html).toContain('role="status"');
    expect(html).toContain("Los anfitriones no pueden hacer reservas");
    expect(html).not.toContain("<form");
  });

  it("casa propia: lo dice expresamente (R-05)", () => {
    const html = renderToStaticMarkup(<BookingNotice access="own-house" houseId={HOUSE_ID} />);
    expect(html).toContain("Esta casa es tuya");
  });
});

describe("PricePreview", () => {
  it("muestra noches × precio = total", () => {
    const html = renderToStaticMarkup(
      <PricePreview checkIn="2027-12-30" checkOut="2028-01-02" pricePerNight={85.5} />,
    );
    expect(html).toMatch(/3 noches × 85,50\s€/);
    expect(html).toMatch(/256,50\s€/);
    expect(html).toContain('aria-live="polite"');
  });

  it("sin fechas válidas pide elegirlas", () => {
    const html = renderToStaticMarkup(
      <PricePreview checkIn="2027-12-30" checkOut="2027-12-30" pricePerNight={85.5} />,
    );
    expect(html).toContain("Elige las fechas");
  });
});

describe("BookingConfirmation", () => {
  it("muestra fechas, huéspedes, total del servidor y enlace a Mis reservas", () => {
    const html = renderToStaticMarkup(
      <BookingConfirmation
        booking={{
          id: "b1",
          checkIn: "2027-01-15",
          checkOut: "2027-01-18",
          guests: 2,
          nights: 3,
          totalCents: 25_650,
        }}
      />,
    );
    expect(html).toContain('role="status"');
    expect(html).toContain("Reserva confirmada");
    expect(html).toMatch(/15 ene 2027/);
    expect(html).toMatch(/18 ene 2027/);
    expect(html).toContain("2 huéspedes");
    expect(html).toContain("3 noches");
    expect(html).toMatch(/256,50\s€/);
    expect(html).toContain('href="/mis-reservas"');
  });
});
