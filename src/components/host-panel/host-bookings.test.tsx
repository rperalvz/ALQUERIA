import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { HostBookingsView } from "@/components/host-panel/host-bookings";
import type { HostBooking, HostHouse } from "@/lib/bookings/host-bookings";
import type { HostBookingsResult } from "@/lib/bookings/queries";

const HOST_ID = "11111111-1111-1111-1111-111111111111";
const GUEST_ID = "33333333-3333-3333-3333-333333333333";
const GUEST2_ID = "44444444-4444-4444-4444-444444444444";
const TODAY = "2027-01-10";
const SUPABASE_URL = "https://example.supabase.co";
const H1 = "a1000000-0000-0000-0000-000000000001";
const H2 = "a1000000-0000-0000-0000-000000000002";

const houses: HostHouse[] = [
  { id: H1, title: "Casa del Olivo" },
  { id: H2, title: "Masía del Río" },
];

function booking(overrides: Partial<HostBooking> & Pick<HostBooking, "id">): HostBooking {
  return {
    houseId: H1,
    houseTitle: "Casa del Olivo",
    houseProvince: "Teruel",
    mainPhotoPath: null,
    checkIn: "2027-01-15",
    checkOut: "2027-01-18",
    nights: 3,
    guests: 2,
    totalCents: 30_000,
    status: "confirmed",
    cancelledBy: null,
    cancelledAt: null,
    guestId: GUEST_ID,
    guestName: "Gema Guest",
    ...overrides,
  };
}

const upcoming = booking({ id: "b0000000-0000-0000-0000-000000000001" });
const startsToday = booking({
  id: "b0000000-0000-0000-0000-000000000002",
  houseId: H2,
  houseTitle: "Masía del Río",
  checkIn: TODAY,
  checkOut: "2027-01-12",
  nights: 2,
  guestId: GUEST2_ID,
  guestName: "Gil Guest",
});
const finished = booking({
  id: "b0000000-0000-0000-0000-000000000003",
  checkIn: "2027-01-02",
  checkOut: "2027-01-05",
});
const cancelledByMe = booking({
  id: "b0000000-0000-0000-0000-000000000004",
  status: "cancelled",
  cancelledBy: HOST_ID,
  cancelledAt: "2027-01-09T10:00:00+00:00",
  checkIn: "2027-02-01",
  checkOut: "2027-02-03",
});
const cancelledByGuest = booking({
  id: "b0000000-0000-0000-0000-000000000005",
  houseId: H2,
  houseTitle: "Masía del Río",
  status: "cancelled",
  cancelledBy: GUEST2_ID,
  cancelledAt: "2027-01-08T10:00:00+00:00",
  guestId: GUEST2_ID,
  guestName: "Gil Guest",
});
const cancelledUnknown = booking({
  id: "b0000000-0000-0000-0000-000000000006",
  status: "cancelled",
  cancelledBy: null,
  cancelledAt: null,
  guestName: "Inquilino",
});

const all = [cancelledByGuest, finished, upcoming, cancelledByMe, startsToday, cancelledUnknown];

function render(result: HostBookingsResult, cancelledId: string | null = null) {
  return renderToStaticMarkup(
    <HostBookingsView
      result={result}
      today={TODAY}
      userId={HOST_ID}
      supabaseUrl={SUPABASE_URL}
      cancelledId={cancelledId}
    />,
  );
}

function renderOk(bookings: HostBooking[], cancelledId: string | null = null, selectedHouseId: string | null = null) {
  return render({ status: "ok", houses, selectedHouseId, bookings }, cancelledId);
}

/** HTML de la sección cuyo encabezado tiene ese id. */
function section(html: string, id: string): string {
  const start = html.indexOf(`aria-labelledby="host-bookings-${id}"`);
  expect(start).toBeGreaterThan(-1);
  const end = html.indexOf("</section>", start);
  return html.slice(start, end);
}

describe("HostBookingsView", () => {
  it("agrupa como «Mis reservas», con encabezados h3 y títulos de casa h4", () => {
    const html = renderOk(all);
    expect(html).toMatch(/<h3 id="host-bookings-upcoming"[^>]*>Próximas/);
    expect(html).toMatch(/<h3 id="host-bookings-past"[^>]*>En curso y pasadas/);
    expect(html).toMatch(/<h3 id="host-bookings-cancelled"[^>]*>Canceladas/);
    expect(html).toMatch(/<h4[^>]*><a [^>]*href="\/casas\/a1000000-0000-0000-0000-000000000001"/);

    expect(section(html, "upcoming")).toContain("Casa del Olivo");
    expect(section(html, "past")).toContain("Masía del Río");
    expect(section(html, "cancelled").match(/<article/g)).toHaveLength(3);
  });

  it("cada reserva muestra casa con enlace, inquilino, fechas, noches, huéspedes, total y estado", () => {
    const html = section(renderOk([upcoming]), "upcoming");
    expect(html).toContain(`href="/casas/${H1}"`);
    expect(html).toMatch(/Reservada por<\/dt><dd[^>]*>Gema Guest<\/dd>/);
    expect(html).toMatch(/15 ene 2027/);
    expect(html).toMatch(/18 ene 2027/);
    expect(html).toContain("3 noches");
    expect(html).toContain("2 huéspedes");
    expect(html).toMatch(/300\s€/);
    expect(html).toContain("Confirmada");
  });

  it("si el nombre no se pudo leer, muestra «Inquilino»", () => {
    const html = section(renderOk(all), "cancelled");
    expect(html).toMatch(/Reservada por<\/dt><dd[^>]*>Inquilino<\/dd>/);
  });

  it("C-02: el botón de cancelar solo en Próximas, con la casa, el inquilino y las fechas en su nombre", () => {
    const html = renderOk(all);
    expect(section(html, "upcoming")).toMatch(
      /Cancelar reserva<span class="sr-only"> de Gema Guest en Casa del Olivo, del .*15 ene 2027 al .*18 ene 2027<\/span>/,
    );
    expect(section(html, "past")).not.toContain("Cancelar reserva");
    expect(section(html, "cancelled")).not.toContain("Cancelar reserva");
    expect(html.match(/Cancelar reserva/g)).toHaveLength(1);
    // La confirmación no se muestra hasta pulsar el botón (dos pasos).
    expect(html).not.toContain('<form action');
  });

  it("canceladas desde el punto de vista del anfitrión", () => {
    const html = section(renderOk(all), "cancelled");
    expect(html).toMatch(/Cancelada por ti el 9 ene 2027/);
    expect(html).toMatch(/Cancelada por el inquilino el 8 ene 2027/);
    expect(html).toMatch(/>Cancelada<\/p>/);
    expect(html).not.toContain("Cancelada por el anfitrión");
  });

  it("aviso de éxito role=status solo si la reserva de la URL la ha cancelado él", () => {
    const html = renderOk(all, cancelledByMe.id);
    expect(html).toMatch(/role="status"[^>]*>Has cancelado la reserva de Gema Guest en Casa del Olivo/);
    expect(html).toContain("vuelven a estar disponibles");

    expect(renderOk(all, upcoming.id)).not.toContain("Has cancelado");
    expect(renderOk(all, cancelledByGuest.id)).not.toContain("Has cancelado");
  });

  it("filtro por casa: formulario GET con sus casas y la seleccionada", () => {
    const html = renderOk([upcoming], null, H1);
    expect(html).toMatch(/<form[^>]*action="\/anfitrion" method="get"/);
    expect(html).toMatch(/<label for="host-bookings-house"[^>]*>Casa<\/label>/);
    expect(html).toContain('name="casa"');
    expect(html).toMatch(new RegExp(`<option value="${H1}" selected="">Casa del Olivo</option>`));
    expect(html).toContain('<option value="">Todas mis casas</option>');
  });

  it("con una sola casa no hay filtro", () => {
    const html = render({ status: "ok", houses: [houses[0] as HostHouse], selectedHouseId: null, bookings: [upcoming] });
    expect(html).not.toContain('name="casa"');
  });

  it("casa del filtro ajena o inválida: aviso y ninguna reserva", () => {
    const html = render({ status: "unknown-house", houses });
    expect(html).toContain("Esa casa no está entre las tuyas");
    expect(html).toContain('href="/anfitrion"');
    expect(html).not.toContain("<article");
  });

  it("sin casas: estado vacío con enlace a publicar (T11)", () => {
    const html = render({ status: "no-houses" });
    expect(html).toContain("Aún no has publicado casas");
    expect(html).toMatch(/<a [^>]*href="\/anfitrion\/casas\/nueva"[^>]*>Publicar una casa<\/a>/);
    expect(html).not.toContain("<section");
  });

  it("con casas pero sin reservas", () => {
    expect(renderOk([])).toContain("Tus casas aún no tienen reservas.");
    expect(renderOk([], null, H1)).toContain("Esta casa aún no tiene reservas.");
    expect(renderOk([])).not.toContain("<section");
  });

  it("D-07: error de lectura → alerta, nunca una lista vacía", () => {
    const html = render({ status: "error" });
    expect(html).toContain('role="alert"');
    expect(html).toContain("No hemos podido cargar las reservas de tus casas");
    expect(html).not.toContain("aún no tienen reservas");
  });
});
