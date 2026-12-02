import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { MyBookingsView } from "@/components/my-bookings/my-bookings";
import type { MyBooking } from "@/lib/bookings/my-bookings";
import type { MyReview } from "@/lib/reviews/eligibility";

const GUEST_ID = "33333333-3333-3333-3333-333333333333";
const HOST_ID = "11111111-1111-1111-1111-111111111111";
const TODAY = "2027-01-10";
const SUPABASE_URL = "https://example.supabase.co";

function booking(overrides: Partial<MyBooking> & Pick<MyBooking, "id">): MyBooking {
  return {
    houseId: "a1000000-0000-0000-0000-000000000001",
    houseTitle: "Casa del Olivo",
    houseProvince: "Teruel",
    mainPhotoPath: "a1/1.webp",
    checkIn: "2027-01-15",
    checkOut: "2027-01-18",
    nights: 3,
    guests: 2,
    totalCents: 25_650,
    status: "confirmed",
    cancelledBy: null,
    cancelledAt: null,
    ...overrides,
  };
}

const upcoming = booking({ id: "b0000000-0000-0000-0000-000000000001" });
const startsToday = booking({
  id: "b0000000-0000-0000-0000-000000000002",
  houseTitle: "Masía del Río",
  checkIn: TODAY,
  checkOut: "2027-01-12",
  nights: 2,
});
const finished = booking({
  id: "b0000000-0000-0000-0000-000000000003",
  houseTitle: "Cortijo Viejo",
  checkIn: "2027-01-02",
  checkOut: "2027-01-05",
});
const cancelledByMe = booking({
  id: "b0000000-0000-0000-0000-000000000004",
  houseTitle: "Borda Alta",
  status: "cancelled",
  cancelledBy: GUEST_ID,
  cancelledAt: "2027-01-09T10:00:00+00:00",
  checkIn: "2027-02-01",
  checkOut: "2027-02-03",
});
const cancelledByHost = booking({
  id: "b0000000-0000-0000-0000-000000000005",
  houseTitle: "Casa Pairal",
  status: "cancelled",
  cancelledBy: HOST_ID,
  cancelledAt: "2027-01-08T10:00:00+00:00",
});

function render(
  bookings: MyBooking[],
  cancelledId: string | null = null,
  options: Readonly<{
    reviews?: ReadonlyMap<string, MyReview> | null;
    reviewedId?: string | null;
  }> = {},
) {
  return renderToStaticMarkup(
    <MyBookingsView
      result={{ status: "ok", bookings }}
      reviews={options.reviews === undefined ? new Map() : options.reviews}
      today={TODAY}
      userId={GUEST_ID}
      supabaseUrl={SUPABASE_URL}
      cancelledId={cancelledId}
      reviewedId={options.reviewedId ?? null}
    />,
  );
}

/** HTML de la sección cuyo encabezado tiene ese id. */
function section(html: string, id: string): string {
  const start = html.indexOf(`aria-labelledby="my-bookings-${id}"`);
  expect(start).toBeGreaterThan(-1);
  const end = html.indexOf("</section>", start);
  return html.slice(start, end);
}

describe("MyBookingsView", () => {
  const all = [cancelledByHost, finished, upcoming, cancelledByMe, startsToday];

  it("agrupa en tres secciones con encabezado", () => {
    const html = render(all);
    expect(html).toMatch(/<h2 id="my-bookings-upcoming"[^>]*>Próximas/);
    expect(html).toMatch(/<h2 id="my-bookings-past"[^>]*>En curso y pasadas/);
    expect(html).toMatch(/<h2 id="my-bookings-cancelled"[^>]*>Canceladas/);

    expect(section(html, "upcoming")).toContain("Casa del Olivo");
    expect(section(html, "past")).toContain("Masía del Río");
    expect(section(html, "past")).toContain("Cortijo Viejo");
    expect(section(html, "cancelled")).toContain("Borda Alta");
    expect(section(html, "cancelled")).toContain("Casa Pairal");
  });

  it("muestra casa (enlace, provincia, foto), fechas, noches, huéspedes y total", () => {
    const html = section(render([upcoming]), "upcoming");
    expect(html).toContain(`href="/casas/${upcoming.houseId}"`);
    expect(html).toContain("Teruel");
    expect(html).toContain(`${SUPABASE_URL}/storage/v1/object/public/house-photos/a1/1.webp`);
    expect(html).toMatch(/15 ene 2027/);
    expect(html).toMatch(/18 ene 2027/);
    expect(html).toContain("3 noches");
    expect(html).toContain("2 huéspedes");
    expect(html).toMatch(/256,50\s€/);
    expect(html).toContain("Confirmada");
  });

  it("C-02: el botón de cancelar solo aparece en las próximas, con la casa y las fechas en su nombre", () => {
    const html = render(all);
    expect(section(html, "upcoming")).toMatch(
      /Cancelar reserva<span class="sr-only"> en Casa del Olivo, del .*15 ene 2027 al .*18 ene 2027<\/span>/,
    );
    // Ni en curso / empieza hoy, ni terminadas, ni canceladas.
    expect(section(html, "past")).not.toContain("Cancelar reserva");
    expect(section(html, "cancelled")).not.toContain("Cancelar reserva");
    expect(html.match(/Cancelar reserva/g)).toHaveLength(1);
    // La confirmación no se muestra hasta pulsar el botón (sin window.confirm).
    expect(html).not.toContain("<form");
  });

  it("estado de las pasadas: en curso o terminada", () => {
    const html = section(render(all), "past");
    expect(html).toContain("En curso");
    expect(html).toContain("Terminada");
  });

  it("canceladas: quién canceló y cuándo, sin nombres de perfiles", () => {
    const html = section(render(all), "cancelled");
    expect(html).toMatch(/Cancelada por ti el 9 ene 2027/);
    expect(html).toMatch(/Cancelada por el anfitrión el 8 ene 2027/);
  });

  it("aviso de éxito role=status solo si la reserva de la URL la ha cancelado él", () => {
    const html = render(all, cancelledByMe.id);
    expect(html).toMatch(/role="status"[^>]*>Has cancelado tu reserva en Borda Alta/);
    expect(html).toContain("vuelven a estar disponibles");

    // Id de otra reserva (no cancelada, o cancelada por el anfitrión): sin aviso.
    expect(render(all, upcoming.id)).not.toContain("Has cancelado");
    expect(render(all, cancelledByHost.id)).not.toContain("Has cancelado");
  });

  it("secciones vacías con un texto propio", () => {
    const html = render([upcoming]);
    expect(section(html, "past")).toContain("No tienes estancias en curso ni pasadas.");
    expect(section(html, "cancelled")).toContain("No tienes reservas canceladas.");
  });

  it("sin reservas: estado vacío con enlace al catálogo", () => {
    const html = render([]);
    expect(html).toContain("Todavía no tienes reservas");
    expect(html).toContain('href="/"');
    expect(html).not.toContain("<section");
  });

  it("D-07: error de lectura → alerta, nunca una lista vacía", () => {
    const html = renderToStaticMarkup(
      <MyBookingsView
        result={{ status: "error" }}
        reviews={new Map()}
        today={TODAY}
        userId={GUEST_ID}
        supabaseUrl={SUPABASE_URL}
        cancelledId={null}
        reviewedId={null}
      />,
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain("No hemos podido cargar tus reservas");
    expect(html).not.toContain("Todavía no tienes reservas");
  });

  describe("T12: valorar estancias terminadas", () => {
    // Sale hoy (frontera de V-01: ya se puede valorar).
    const endsToday = booking({
      id: "b0000000-0000-0000-0000-000000000006",
      houseTitle: "Casa Rural El Pinar",
      checkIn: "2027-01-07",
      checkOut: TODAY,
    });
    // Valorada (V-02: ya no se puede volver a valorar).
    const reviewed = booking({
      id: "b0000000-0000-0000-0000-000000000007",
      houseTitle: "Cabaña del Lago",
      checkIn: "2026-12-20",
      checkOut: "2026-12-23",
    });
    const reviews = new Map<string, MyReview>([
      [reviewed.id, { bookingId: reviewed.id, rating: 4, comment: "Muy tranquila" }],
    ]);
    const withReviews = [...all, endsToday, reviewed];

    it("V-01: «Valorar» solo en las confirmadas terminadas sin valoración (incluida la que sale hoy)", () => {
      const html = render(withReviews, null, { reviews });
      const past = section(html, "past");
      expect(past).toContain(`href="/mis-reservas/${finished.id}/valorar"`);
      expect(past).toContain(`href="/mis-reservas/${endsToday.id}/valorar"`);
      expect(past).toMatch(
        /Valorar estancia<span class="sr-only"> en Cortijo Viejo, del .*2 ene 2027 al .*5 ene 2027<\/span>/,
      );
      // Ni en curso (sale el 12), ni ya valoradas, ni próximas, ni canceladas.
      expect(past).not.toContain(`/mis-reservas/${startsToday.id}/valorar`);
      expect(past).not.toContain(`/mis-reservas/${reviewed.id}/valorar`);
      expect(section(html, "upcoming")).not.toContain("Valorar");
      expect(section(html, "cancelled")).not.toContain("Valorar");
      expect(section(html, "cancelled")).not.toContain("Tu valoración");
      expect(html.match(/Valorar estancia/g)).toHaveLength(2);
    });

    it("V-02: las ya valoradas muestran «Tu valoración: N★» y el comentario", () => {
      const past = section(render(withReviews, null, { reviews }), "past");
      expect(past).toMatch(/Tu valoración:<\/span> 4<span aria-hidden="true"[^>]*>★<\/span>/);
      expect(past).toContain("4 estrellas de 5");
      expect(past).toContain("Muy tranquila");
      expect(past.match(/Tu valoración/g)).toHaveLength(1);
    });

    it("D-07: si no se pueden leer las valoraciones, avisa y no ofrece «Valorar»", () => {
      const html = render(withReviews, null, { reviews: null });
      expect(html).toMatch(/role="alert"[^>]*>No hemos podido comprobar tus valoraciones/);
      expect(html).not.toContain("Valorar estancia");
      expect(html).not.toContain("Tu valoración");
      // Las reservas se siguen mostrando.
      expect(section(html, "past")).toContain("Cortijo Viejo");
    });

    it("aviso de éxito role=status solo si la reserva de la URL es suya y está valorada", () => {
      const html = render(withReviews, null, { reviews, reviewedId: reviewed.id });
      expect(html).toMatch(/role="status"[^>]*>¡Gracias! Hemos guardado tu valoración de Cabaña del Lago/);
      expect(html).toContain(`href="/casas/${reviewed.houseId}"`);

      expect(render(withReviews, null, { reviews, reviewedId: finished.id })).not.toContain("¡Gracias!");
      expect(
        render(withReviews, null, { reviews, reviewedId: "b0000000-0000-0000-0000-0000000000ff" }),
      ).not.toContain("¡Gracias!");
    });

    it("el aviso de valorada no rompe el de cancelada", () => {
      const html = render(withReviews, cancelledByMe.id, { reviews, reviewedId: reviewed.id });
      expect(html).toContain("Has cancelado tu reserva en Borda Alta");
      expect(html).toContain("¡Gracias! Hemos guardado tu valoración");
    });
  });
});
