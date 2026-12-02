import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ReviewForm } from "@/components/review/review-form";
import { ReviewStayView } from "@/components/review/review-stay";
import type { MyBooking } from "@/lib/bookings/my-bookings";
import type { ReviewTargetResult } from "@/lib/reviews/queries";

const TODAY = "2027-01-10";
const BOOKING_ID = "b0000000-0000-0000-0000-000000000001";

const finished: MyBooking = {
  id: BOOKING_ID,
  houseId: "a1000000-0000-0000-0000-000000000001",
  houseTitle: "Casa del Olivo",
  houseProvince: "Teruel",
  mainPhotoPath: null,
  checkIn: "2027-01-05",
  checkOut: TODAY,
  nights: 5,
  guests: 2,
  totalCents: 50_000,
  status: "confirmed",
  cancelledBy: null,
  cancelledAt: null,
};

function render(result: ReviewTargetResult) {
  return renderToStaticMarkup(<ReviewStayView result={result} today={TODAY} />);
}

describe("ReviewForm", () => {
  const html = renderToStaticMarkup(<ReviewForm bookingId={BOOKING_ID} />);

  it("la nota son 5 radios dentro de un fieldset con legend (sin JavaScript)", () => {
    expect(html).toMatch(/<fieldset[^>]*>\s*<legend[^>]*>Nota<\/legend>/);
    const radios = html.match(/<input type="radio"[^>]*>/g) ?? [];
    expect(radios).toHaveLength(5);
    radios.forEach((radio, index) => {
      expect(radio).toContain('name="rating"');
      expect(radio).toContain(`value="${index + 1}"`);
    });
    // Cada radio está dentro de su label, con un nombre accesible claro.
    expect(html).toContain("1 estrella de 5");
    expect(html).toContain("5 estrellas de 5");
    expect(html).not.toMatch(/ checked=""/);
  });

  it("comentario opcional con label y máximo de 1000 caracteres", () => {
    expect(html).toMatch(/<label for="review-comment"[^>]*>Comentario \(opcional\)/);
    expect(html).toMatch(/<textarea[^>]*id="review-comment"[^>]*name="comment"[^>]*maxLength="1000"/);
  });

  it("envía el id de la reserva, nunca house_id ni guest_id", () => {
    expect(html).toContain(`<input type="hidden" name="bookingId" value="${BOOKING_ID}"/>`);
    expect(html).not.toMatch(/house_?id|guest_?id/i);
  });

  it("avisa de que la valoración es definitiva y el botón lo referencia", () => {
    expect(html).toMatch(/id="review-final-warning"[^>]*>.*definitiva.*no se puede modificar/);
    expect(html).toMatch(/<button type="submit"[^>]*aria-describedby="review-final-warning"/);
    expect(html).toContain("Enviar valoración");
  });

  it("al empezar no muestra errores", () => {
    expect(html).not.toContain('role="alert"');
    expect(html).not.toContain("aria-invalid");
  });
});

describe("ReviewStayView", () => {
  it("V-01: confirmada que sale hoy y sin valoración → datos de la estancia y formulario", () => {
    const html = render({ status: "ok", booking: finished, review: null });
    expect(html).toContain("Casa del Olivo");
    expect(html).toContain(`href="/casas/${finished.houseId}"`);
    expect(html).toContain("Teruel");
    expect(html).toMatch(/5 ene 2027/);
    expect(html).toMatch(/10 ene 2027/);
    expect(html).toContain("5 noches");
    expect(html).toContain("<form");
    expect(html).toContain('name="rating"');
  });

  it("V-01: aún no ha terminado (sale mañana) → aviso con la fecha, sin formulario", () => {
    const html = render({ status: "ok", booking: { ...finished, checkOut: "2027-01-11" }, review: null });
    expect(html).not.toContain("<form");
    expect(html).toMatch(/todavía no ha terminado.*11 ene 2027/);
    expect(html).toContain('href="/mis-reservas"');
  });

  it("V-01: cancelada → aviso, sin formulario", () => {
    const html = render({
      status: "ok",
      booking: { ...finished, status: "cancelled", cancelledAt: "2027-01-01T10:00:00Z" },
      review: null,
    });
    expect(html).not.toContain("<form");
    expect(html).toContain("está cancelada");
    expect(html).toContain('href="/mis-reservas"');
  });

  it("V-02: ya valorada → muestra la valoración existente, sin formulario", () => {
    const html = render({
      status: "ok",
      booking: finished,
      review: { bookingId: BOOKING_ID, rating: 2, comment: "Algo ruidosa" },
    });
    expect(html).not.toContain("<form");
    expect(html).toContain("Ya has valorado esta estancia");
    expect(html).toContain("2 estrellas de 5");
    expect(html).toContain("Algo ruidosa");
    expect(html).toContain('href="/mis-reservas"');
  });

  it("no existe o no es suya → aviso claro con enlace de vuelta", () => {
    const html = render({ status: "not_found" });
    expect(html).toContain("No hemos encontrado esa reserva entre las tuyas");
    expect(html).toContain('href="/mis-reservas"');
    expect(html).not.toContain("<form");
  });

  it("D-07: error de lectura → alerta, sin formulario", () => {
    const html = render({ status: "error" });
    expect(html).toMatch(/role="alert"[^>]*>No hemos podido cargar la reserva/);
    expect(html).not.toContain("<form");
  });
});
