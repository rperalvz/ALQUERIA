import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { BarChart } from "@/components/host-stats/bar-chart";
import { HostStatsView, cancellationDetail } from "@/components/host-stats/host-stats";
import { MonthSelector } from "@/components/host-stats/month-selector";
import { computeHostStats, type StatsBooking } from "@/lib/stats/aggregate";
import { formatEuroCents } from "@/lib/stats/format";

const HOST = "11111111-1111-1111-1111-111111111111";
const GUEST = "33333333-3333-3333-3333-333333333333";
const H1 = "a1000000-0000-0000-0000-000000000001";
const H2 = "a1000000-0000-0000-0000-000000000002";
const CURRENT = "2027-01";

/** Intl usa espacios de no separación: se normalizan para buscar texto. */
const plain = (html: string) => html.replace(/ | /g, " ");

function booking(overrides: Partial<StatsBooking>): StatsBooking {
  return {
    id: "b1",
    houseId: H1,
    guestId: GUEST,
    checkIn: "2027-01-10",
    checkOut: "2027-01-13",
    totalCents: 30_000,
    status: "confirmed",
    cancelledBy: null,
    ...overrides,
  };
}

const stats = computeHostStats({
  hostId: HOST,
  month: CURRENT,
  houses: [
    { id: H1, title: "Casa del Olivo" },
    { id: H2, title: "Masía <sin> reservas" },
  ],
  bookings: [
    booking({ id: "b1" }),
    booking({
      id: "b2",
      status: "cancelled",
      cancelledBy: HOST,
      checkIn: "2027-01-20",
      checkOut: "2027-01-25",
      totalCents: 77_700,
    }),
  ],
  reviews: [
    { houseId: H1, rating: 5 },
    { houseId: H1, rating: 4 },
  ],
});

const valid = { month: CURRENT, invalid: false };

describe("HostStatsView", () => {
  it("anfitrión sin casas: mensaje con enlace a publicar, sin selector ni cifras", () => {
    const html = renderToStaticMarkup(
      <HostStatsView result={{ status: "no-houses" }} selection={valid} currentMonth={CURRENT} />,
    );
    expect(html).toContain("Aún no has publicado casas");
    expect(html).toContain('href="/anfitrion/casas/nueva"');
    expect(html).not.toContain("<form");
  });

  it("D-07: un error de lectura muestra un mensaje comprensible", () => {
    const html = renderToStaticMarkup(
      <HostStatsView result={{ status: "error" }} selection={valid} currentMonth={CURRENT} />,
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain("No hemos podido cargar las estadísticas de tus casas");
    expect(html).not.toContain("<table");
  });

  it("un ?mes= no válido avisa de que se muestra el mes actual", () => {
    const html = renderToStaticMarkup(
      <HostStatsView
        result={{ status: "ok", stats }}
        selection={{ month: CURRENT, invalid: true }}
        currentMonth={CURRENT}
      />,
    );
    expect(html).toContain('role="status"');
    expect(html).toContain("El mes indicado no es válido. Se muestran las estadísticas de Enero de 2027.");
  });

  describe("con datos", () => {
    const html = plain(
      renderToStaticMarkup(
        <HostStatsView result={{ status: "ok", stats }} selection={valid} currentMonth={CURRENT} />,
      ),
    );

    it("secciones con h2: resumen del mes, por casa y últimos 12 meses", () => {
      expect(html).toMatch(/<h2[^>]*>Enero de 2027<\/h2>/);
      expect(html).toMatch(/<h2[^>]*>Por casa<\/h2>/);
      expect(html).toMatch(/<h2[^>]*>Últimos 12 meses<\/h2>/);
      expect(html).not.toContain("<h1");
    });

    it("tarjetas: la cancelada no suma ingresos ni noches, pero sí a la tasa", () => {
      expect(html).toContain("Reservas confirmadas");
      expect(html).toContain("300,00 €");
      expect(html).not.toContain("777,00 €");
      expect(html).toContain("Ocupación: 4,8 % de 62 noches disponibles.");
      expect(html).toContain("50 %");
      expect(html).toContain("1 cancelada de 2 reservas. Inquilinos: 0 · Tú: 1.");
      expect(html).toContain("4,5 de 5");
      expect(html).toContain("2 valoraciones en total (todo el histórico).");
    });

    it("tabla por casa: también las casas sin reservas, con ceros y «—», y el texto escapado", () => {
      expect(html).toContain('<th scope="row" class="px-3 py-2 text-left font-medium text-stone-900">Casa del Olivo</th>');
      expect(html).toContain("Masía &lt;sin&gt; reservas");
      expect(html).not.toContain("Masía <sin> reservas");
      expect(html).toContain("0,00 €");
      expect(html).toContain("—");
      expect(html).toContain("Todas tus casas");
    });

    it("gráficas accesibles con alternativa en tabla y el selector sin JavaScript", () => {
      expect(html.match(/role="img"/g)).toHaveLength(2);
      expect(html).toContain("Ingresos por mes");
      expect(html).toContain("Noches ocupadas por mes");
      expect(html).toContain("<details");
      expect(html).toContain("Datos de los últimos 12 meses");
      expect(html).toContain("Febrero de 2026");
      expect(html).toContain('method="get"');
      expect(html).not.toContain("<script");
    });
  });
});

describe("cancellationDetail", () => {
  it("sin reservas en el mes", () => {
    expect(cancellationDetail(stats.houses[1]?.metrics.cancellation ?? stats.total.cancellation)).toBe(
      "Sin reservas en el mes.",
    );
  });

  it("muestra los desconocidos solo si los hay", () => {
    expect(
      cancellationDetail({ total: 4, cancelled: 3, byGuest: 1, byHost: 1, byUnknown: 1, rate: 0.75 }),
    ).toBe("3 canceladas de 4 reservas. Inquilinos: 1 · Tú: 1 · Sin identificar: 1.");
    expect(
      cancellationDetail({ total: 1, cancelled: 1, byGuest: 1, byHost: 0, byUnknown: 0, rate: 1 }),
    ).toBe("1 cancelada de 1 reserva. Inquilinos: 1 · Tú: 0.");
  });

  it("formatea los recuentos grandes con separador de miles", () => {
    const detail = cancellationDetail({
      total: 50_000,
      cancelled: 30_000,
      byGuest: 10_000,
      byHost: 20_000,
      byUnknown: 0,
      rate: 0.48,
    });
    expect(detail).toBe("30.000 canceladas de 50.000 reservas. Inquilinos: 10.000 · Tú: 20.000.");
  });
});

describe("MonthSelector", () => {
  it("formulario GET con <input type=month> y enlaces al mes anterior y siguiente", () => {
    const html = renderToStaticMarkup(<MonthSelector month="2026-12" currentMonth={CURRENT} />);
    expect(html).toContain('method="get"');
    expect(html).toContain('action="/anfitrion/estadisticas"');
    expect(html).toContain('type="month"');
    // `pattern` y `placeholder` no son válidos en <input type="month">.
    expect(html).not.toContain("pattern=");
    expect(html).not.toContain("placeholder=");
    expect(html).toContain('name="mes"');
    expect(html).toContain('value="2026-12"');
    expect(html).toContain('href="/anfitrion/estadisticas?mes=2026-11"');
    // El siguiente es el mes actual: enlace sin parámetro.
    expect(html).toContain('href="/anfitrion/estadisticas"');
    expect(html).toContain("Mes anterior: Noviembre de 2026");
    expect(html).toContain("Volver al mes actual");
  });

  it("en el mes actual no muestra «Volver al mes actual»", () => {
    const html = renderToStaticMarkup(<MonthSelector month={CURRENT} currentMonth={CURRENT} />);
    expect(html).not.toContain("Volver al mes actual");
    expect(html).toContain('href="/anfitrion/estadisticas?mes=2027-02"');
  });
});

describe("BarChart", () => {
  const points = [
    { month: "2026-12", value: 0 },
    { month: "2027-01", value: 30_000 },
  ];

  it("barras proporcionales, mes elegido resaltado y descripción con el máximo", () => {
    const html = plain(
      renderToStaticMarkup(
        <BarChart
          id="chart"
          title="Ingresos por mes"
          points={points}
          formatValue={formatEuroCents}
          selectedMonth="2027-01"
          dataTableTitle="Datos"
        />,
      ),
    );
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-labelledby="chart-title"');
    expect(html).toContain('aria-describedby="chart-description"');
    expect(html).toContain("Barras de Diciembre de 2026 a Enero de 2027.");
    expect(html).toContain("Máximo: 300,00 € en Enero de 2027.");
    expect(html).toContain("height:0%");
    expect(html).toContain("height:100%");
    expect(html).toContain("bg-emerald-800");
    expect(html).toContain('title="Enero de 2027: 300,00 €"');
  });

  it("sin datos lo dice, sin barras con altura", () => {
    const html = renderToStaticMarkup(
      <BarChart
        id="empty"
        title="Noches"
        points={points.map((point) => ({ ...point, value: 0 }))}
        formatValue={String}
        selectedMonth="2027-01"
        dataTableTitle="Datos"
      />,
    );
    expect(html).toContain("Sin datos en estos meses.");
    expect(html).not.toContain("height:100%");
  });
});
