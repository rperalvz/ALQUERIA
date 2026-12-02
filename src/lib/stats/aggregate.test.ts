import { describe, expect, it } from "vitest";

import {
  SERIES_MONTHS,
  computeHostStats,
  computeMonthMetrics,
  computeMonthlySeries,
  ratio,
  whoCancelled,
  type StatsBooking,
  type StatsHouse,
} from "@/lib/stats/aggregate";

const HOST = "11111111-1111-1111-1111-111111111111";
const GUEST = "33333333-3333-3333-3333-333333333333";
const GUEST2 = "44444444-4444-4444-4444-444444444444";
const STRANGER = "99999999-9999-9999-9999-999999999999";
const H1 = "a1000000-0000-0000-0000-000000000001";
const H2 = "a1000000-0000-0000-0000-000000000002";
const H3 = "a1000000-0000-0000-0000-000000000003";
const FOREIGN = "f0000000-0000-0000-0000-000000000001";

let sequence = 0;
function booking(overrides: Partial<StatsBooking> = {}): StatsBooking {
  sequence += 1;
  return {
    id: `b-${sequence}`,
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

function cancelled(overrides: Partial<StatsBooking> = {}): StatsBooking {
  return booking({ status: "cancelled", cancelledBy: GUEST, ...overrides });
}

const houses: StatsHouse[] = [
  { id: H1, title: "Casa del Olivo" },
  { id: H2, title: "Masía del Río" },
  { id: H3, title: "Cabaña sin reservas" },
];

describe("ratio", () => {
  it("divide, o null si el denominador es 0 (nunca NaN)", () => {
    expect(ratio(1, 4)).toBe(0.25);
    expect(ratio(0, 4)).toBe(0);
    expect(ratio(0, 0)).toBeNull();
    expect(ratio(3, 0)).toBeNull();
  });
});

describe("whoCancelled", () => {
  it("inquilino de la reserva, anfitrión de la casa o desconocido", () => {
    expect(whoCancelled(cancelled({ cancelledBy: GUEST }), HOST)).toBe("guest");
    expect(whoCancelled(cancelled({ cancelledBy: HOST }), HOST)).toBe("host");
    expect(whoCancelled(cancelled({ cancelledBy: null }), HOST)).toBe("unknown");
    expect(whoCancelled(cancelled({ cancelledBy: STRANGER }), HOST)).toBe("unknown");
    // Otro inquilino (no el de esta reserva) no cuenta como «inquilino».
    expect(whoCancelled(cancelled({ cancelledBy: GUEST2 }), HOST)).toBe("unknown");
  });
});

describe("computeMonthMetrics", () => {
  it("mes sin datos: ceros, ocupación 0 % y tasa de cancelación «—» (null)", () => {
    expect(computeMonthMetrics([], "2027-01", 2, HOST)).toEqual({
      confirmedBookings: 0,
      nights: 0,
      capacityNights: 62,
      occupancy: 0,
      revenueCents: 0,
      cancellation: { total: 0, cancelled: 0, byGuest: 0, byHost: 0, byUnknown: 0, rate: null },
    });
  });

  it("sin casas, la ocupación es null (no NaN)", () => {
    expect(computeMonthMetrics([], "2027-01", 0, HOST).occupancy).toBeNull();
  });

  it("cuenta reservas, noches, ocupación e ingresos de las confirmadas del mes", () => {
    const metrics = computeMonthMetrics(
      [
        booking({ checkIn: "2027-01-10", checkOut: "2027-01-13", totalCents: 30_000 }),
        booking({ houseId: H2, checkIn: "2027-01-20", checkOut: "2027-01-25", totalCents: 50_000 }),
      ],
      "2027-01",
      2,
      HOST,
    );
    expect(metrics.confirmedBookings).toBe(2);
    expect(metrics.nights).toBe(8);
    expect(metrics.capacityNights).toBe(62);
    expect(metrics.occupancy).toBeCloseTo(8 / 62);
    expect(metrics.revenueCents).toBe(80_000);
    expect(metrics.cancellation).toMatchObject({ total: 2, cancelled: 0, rate: 0 });
  });

  it("las canceladas NO cuentan para reservas, noches, ocupación ni ingresos", () => {
    const metrics = computeMonthMetrics(
      [
        booking({ totalCents: 30_000 }),
        cancelled({ checkIn: "2027-01-15", checkOut: "2027-01-20", totalCents: 99_999 }),
        cancelled({ houseId: H2, checkIn: "2027-01-01", checkOut: "2027-02-01", cancelledBy: HOST }),
      ],
      "2027-01",
      2,
      HOST,
    );
    expect(metrics.confirmedBookings).toBe(1);
    expect(metrics.nights).toBe(3);
    expect(metrics.occupancy).toBeCloseTo(3 / 62);
    expect(metrics.revenueCents).toBe(30_000);
    expect(metrics.cancellation).toEqual({
      total: 3,
      cancelled: 2,
      byGuest: 1,
      byHost: 1,
      byUnknown: 0,
      rate: 2 / 3,
    });
  });

  it("solo canceladas: 0 noches e ingresos y tasa del 100 %", () => {
    const metrics = computeMonthMetrics([cancelled(), cancelled()], "2027-01", 1, HOST);
    expect(metrics).toMatchObject({ confirmedBookings: 0, nights: 0, revenueCents: 0, occupancy: 0 });
    expect(metrics.cancellation.rate).toBe(1);
  });

  it("cancelled_by nulo o desconocido cuenta como cancelación «sin identificar»", () => {
    const metrics = computeMonthMetrics(
      [cancelled({ cancelledBy: null }), cancelled({ cancelledBy: STRANGER }), booking()],
      "2027-01",
      1,
      HOST,
    );
    expect(metrics.cancellation).toEqual({
      total: 3,
      cancelled: 2,
      byGuest: 0,
      byHost: 0,
      byUnknown: 2,
      rate: 2 / 3,
    });
  });

  it("una cancelada que cruza meses cuenta en la tasa de cada mes en que tiene noches", () => {
    const crossing = cancelled({ checkIn: "2027-01-30", checkOut: "2027-02-02", cancelledBy: HOST });
    const jan = computeMonthMetrics([crossing], "2027-01", 1, HOST);
    const feb = computeMonthMetrics([crossing], "2027-02", 1, HOST);
    const mar = computeMonthMetrics([crossing], "2027-03", 1, HOST);
    expect(jan.cancellation).toMatchObject({ total: 1, cancelled: 1, byHost: 1, rate: 1 });
    expect(feb.cancellation).toMatchObject({ total: 1, cancelled: 1, byHost: 1, rate: 1 });
    expect(mar.cancellation).toMatchObject({ total: 0, cancelled: 0, rate: null });
    for (const metrics of [jan, feb]) {
      expect(metrics).toMatchObject({ confirmedBookings: 0, nights: 0, revenueCents: 0 });
    }
  });

  it("reserva que empieza el último día del mes: cuenta en ese mes con 1 noche", () => {
    const stay = booking({ checkIn: "2027-01-31", checkOut: "2027-02-04", totalCents: 40_000 });
    expect(computeMonthMetrics([stay], "2027-01", 1, HOST)).toMatchObject({
      confirmedBookings: 1,
      nights: 1,
      revenueCents: 10_000,
    });
    expect(computeMonthMetrics([stay], "2027-02", 1, HOST)).toMatchObject({
      confirmedBookings: 1,
      nights: 3,
      revenueCents: 30_000,
    });
  });

  it("reserva que termina el día 1: no cuenta en ese mes ni para la tasa", () => {
    const stays = [
      booking({ checkIn: "2027-01-29", checkOut: "2027-02-01" }),
      cancelled({ checkIn: "2027-01-29", checkOut: "2027-02-01" }),
    ];
    const feb = computeMonthMetrics(stays, "2027-02", 1, HOST);
    expect(feb).toMatchObject({ confirmedBookings: 0, nights: 0, revenueCents: 0 });
    expect(feb.cancellation.total).toBe(0);
    expect(feb.cancellation.rate).toBeNull();
  });

  it("reserva que cruza el año (dic → ene) cuenta en los dos meses solo sus noches", () => {
    const stay = booking({ checkIn: "2026-12-29", checkOut: "2027-01-03", totalCents: 50_000 });
    expect(computeMonthMetrics([stay], "2026-12", 1, HOST)).toMatchObject({
      confirmedBookings: 1,
      nights: 3,
      revenueCents: 30_000,
    });
    expect(computeMonthMetrics([stay], "2027-01", 1, HOST)).toMatchObject({
      confirmedBookings: 1,
      nights: 2,
      revenueCents: 20_000,
    });
  });

  it("febrero bisiesto: 29 días de capacidad y ocupación completa = 100 %", () => {
    const full = booking({ checkIn: "2028-02-01", checkOut: "2028-03-01", totalCents: 29_000 });
    const metrics = computeMonthMetrics([full], "2028-02", 1, HOST);
    expect(metrics).toMatchObject({ nights: 29, capacityNights: 29, occupancy: 1, revenueCents: 29_000 });
    expect(computeMonthMetrics([], "2027-02", 1, HOST).capacityNights).toBe(28);
  });
});

describe("computeMonthlySeries", () => {
  it("reparte por meses y excluye las canceladas", () => {
    const series = computeMonthlySeries(
      [
        booking({ checkIn: "2026-12-30", checkOut: "2027-01-02", totalCents: 100 }),
        cancelled({ checkIn: "2027-01-05", checkOut: "2027-01-09", totalCents: 40_000 }),
      ],
      ["2026-11", "2026-12", "2027-01"],
    );
    expect(series).toEqual([
      { month: "2026-11", nights: 0, revenueCents: 0 },
      { month: "2026-12", nights: 2, revenueCents: 66 },
      { month: "2027-01", nights: 1, revenueCents: 34 },
    ]);
    // La suma de los meses de la reserva es su total_price exacto.
    expect(series.reduce((sum, point) => sum + point.revenueCents, 0)).toBe(100);
  });
});

describe("computeHostStats", () => {
  const bookings = [
    booking({ houseId: H1, checkIn: "2027-01-10", checkOut: "2027-01-13", totalCents: 30_000 }),
    booking({ houseId: H1, checkIn: "2027-01-30", checkOut: "2027-02-02", totalCents: 100 }),
    booking({ houseId: H2, checkIn: "2026-12-28", checkOut: "2027-01-04", totalCents: 70_000 }),
    cancelled({ houseId: H2, checkIn: "2027-01-15", checkOut: "2027-01-18", cancelledBy: GUEST }),
    cancelled({ houseId: H1, checkIn: "2027-01-20", checkOut: "2027-01-22", cancelledBy: HOST }),
    // Casa ajena: se ignora siempre.
    booking({ houseId: FOREIGN, checkIn: "2027-01-01", checkOut: "2027-01-31", totalCents: 1 }),
  ];
  const reviews = [
    { houseId: H1, rating: 5 },
    { houseId: H1, rating: 4 },
    { houseId: H2, rating: 3 },
    { houseId: FOREIGN, rating: 1 },
  ];
  const stats = computeHostStats({ hostId: HOST, month: "2027-01", houses, bookings, reviews });

  it("agrega todas sus casas en el mes", () => {
    expect(stats.month).toBe("2027-01");
    expect(stats.daysInMonth).toBe(31);
    expect(stats.total.confirmedBookings).toBe(3);
    // H1: 3 + 2 noches; H2: 3 noches de enero (1, 2, 3).
    expect(stats.total.nights).toBe(8);
    expect(stats.total.capacityNights).toBe(93);
    expect(stats.total.occupancy).toBeCloseTo(8 / 93);
    // 30 000 + floor(100·2/3)=66 + 70 000·3/7=30 000.
    expect(stats.total.revenueCents).toBe(60_066);
    expect(stats.total.cancellation).toEqual({
      total: 5,
      cancelled: 2,
      byGuest: 1,
      byHost: 1,
      byUnknown: 0,
      rate: 0.4,
    });
  });

  it("desglosa por casa en el orden recibido, incluidas las casas sin reservas (con ceros)", () => {
    expect(stats.houses.map((house) => house.house.id)).toEqual([H1, H2, H3]);
    const [h1, h2, h3] = stats.houses;
    expect(h1?.metrics).toMatchObject({
      confirmedBookings: 2,
      nights: 5,
      capacityNights: 31,
      revenueCents: 30_066,
    });
    expect(h1?.metrics.cancellation).toMatchObject({ total: 3, cancelled: 1, byHost: 1 });
    expect(h2?.metrics).toMatchObject({ confirmedBookings: 1, nights: 3, revenueCents: 30_000 });
    expect(h2?.metrics.cancellation).toMatchObject({ total: 2, cancelled: 1, byGuest: 1, rate: 0.5 });
    expect(h3?.metrics).toEqual({
      confirmedBookings: 0,
      nights: 0,
      capacityNights: 31,
      occupancy: 0,
      revenueCents: 0,
      cancellation: { total: 0, cancelled: 0, byGuest: 0, byHost: 0, byUnknown: 0, rate: null },
    });
  });

  it("la suma del desglose por casa coincide con el total", () => {
    const sum = (pick: (metrics: (typeof stats.houses)[number]["metrics"]) => number) =>
      stats.houses.reduce((total, house) => total + pick(house.metrics), 0);
    expect(sum((m) => m.confirmedBookings)).toBe(stats.total.confirmedBookings);
    expect(sum((m) => m.nights)).toBe(stats.total.nights);
    expect(sum((m) => m.revenueCents)).toBe(stats.total.revenueCents);
    expect(sum((m) => m.cancellation.cancelled)).toBe(stats.total.cancellation.cancelled);
  });

  it("valoración media de todo el histórico, global y por casa, sin casas ajenas", () => {
    expect(stats.rating).toMatchObject({ count: 3, average: 4 });
    expect(stats.houses[0]?.rating).toMatchObject({ count: 2, average: 4.5 });
    expect(stats.houses[1]?.rating).toMatchObject({ count: 1, average: 3 });
    expect(stats.houses[2]?.rating).toMatchObject({ count: 0, average: null });
  });

  it("serie de 12 meses que termina en el seleccionado, sin canceladas ni casas ajenas", () => {
    expect(stats.series).toHaveLength(SERIES_MONTHS);
    expect(stats.series[0]?.month).toBe("2026-02");
    expect(stats.series[11]).toEqual({ month: "2027-01", nights: 8, revenueCents: 60_066 });
    // Diciembre: 4 noches de la reserva de H2 (28–31).
    expect(stats.series[10]).toEqual({ month: "2026-12", nights: 4, revenueCents: 40_000 });
  });

  it("los meses de una reserva suman exactamente su total_price", () => {
    const february = computeHostStats({ hostId: HOST, month: "2027-02", houses, bookings, reviews });
    const h1Jan = stats.houses[0]?.metrics.revenueCents ?? 0;
    const h1Feb = february.houses[0]?.metrics.revenueCents ?? 0;
    expect(h1Jan + h1Feb).toBe(30_000 + 100);
    const h2Dec = stats.series[10]?.revenueCents ?? 0;
    const h2Jan = stats.houses[1]?.metrics.revenueCents ?? 0;
    expect(h2Dec + h2Jan).toBe(70_000);
  });

  it("anfitrión sin reservas ni valoraciones: todo a cero, tasa «—» y sin media", () => {
    const empty = computeHostStats({
      hostId: HOST,
      month: "2027-01",
      houses: [houses[0] as StatsHouse],
      bookings: [],
      reviews: [],
      seriesMonths: 3,
    });
    expect(empty.total).toMatchObject({ confirmedBookings: 0, nights: 0, revenueCents: 0, occupancy: 0 });
    expect(empty.total.cancellation.rate).toBeNull();
    expect(empty.rating).toMatchObject({ count: 0, average: null });
    expect(empty.series.map((point) => point.month)).toEqual(["2026-11", "2026-12", "2027-01"]);
    expect(empty.series.every((point) => point.nights === 0 && point.revenueCents === 0)).toBe(true);
  });
});
