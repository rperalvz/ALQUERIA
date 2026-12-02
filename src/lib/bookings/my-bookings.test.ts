import { describe, expect, it } from "vitest";

import {
  bookingStatusText,
  canCancel,
  cancellationLabel,
  formatCancellationDate,
  groupMyBookings,
  parseMyBookingRows,
  stayPhase,
  stayRangeLabel,
  type MyBooking,
} from "@/lib/bookings/my-bookings";
import { todayMadrid } from "@/lib/dates";

const GUEST_ID = "33333333-3333-3333-3333-333333333333";
const HOST_ID = "11111111-1111-1111-1111-111111111111";

// 23:30 UTC del 9 de enero = 10 de enero en Madrid.
const NOW = new Date("2027-01-09T23:30:00Z");
const TODAY = todayMadrid(NOW);

function booking(overrides: Partial<MyBooking> & Pick<MyBooking, "id">): MyBooking {
  return {
    houseId: "a1000000-0000-0000-0000-000000000001",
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
    ...overrides,
  };
}

const row = {
  id: "b0000000-0000-0000-0000-000000000001",
  house_id: "a1000000-0000-0000-0000-000000000001",
  check_in: "2027-01-15",
  check_out: "2027-01-18",
  guests: 2,
  total_price: 256.5,
  status: "confirmed",
  cancelled_by: null,
  cancelled_at: null,
  houses: {
    title: "Casa del Olivo",
    province: "Teruel",
    house_photos: [
      { path: "a1/2.webp", position: 2 },
      { path: "a1/1.webp", position: 1 },
    ],
  },
};

describe("parseMyBookingRows", () => {
  it("convierte las filas: noches, total en céntimos y foto principal", () => {
    expect(parseMyBookingRows([row])).toEqual([
      {
        id: row.id,
        houseId: row.house_id,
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
      },
    ]);
  });

  it("acepta total_price como texto, canceladas con fecha y casas sin fotos", () => {
    const [parsed] =
      parseMyBookingRows([
        {
          ...row,
          total_price: "300.00",
          status: "cancelled",
          cancelled_by: GUEST_ID,
          cancelled_at: "2027-01-05T10:11:12.345678+00:00",
          houses: { ...row.houses, house_photos: [] },
        },
      ]) ?? [];
    expect(parsed).toMatchObject({
      totalCents: 30_000,
      status: "cancelled",
      cancelledBy: GUEST_ID,
      cancelledAt: "2027-01-05T10:11:12.345678+00:00",
      mainPhotoPath: null,
    });
  });

  it("lista vacía", () => {
    expect(parseMyBookingRows([])).toEqual([]);
  });

  it("D-07: cualquier fila malformada invalida toda la lista", () => {
    expect(parseMyBookingRows(null)).toBeNull();
    expect(parseMyBookingRows([{ ...row, status: "pending" }])).toBeNull();
    expect(parseMyBookingRows([{ ...row, houses: null }])).toBeNull();
    expect(parseMyBookingRows([{ ...row, total_price: null }])).toBeNull();
    expect(parseMyBookingRows([{ ...row, check_in: "2027-02-30" }])).toBeNull();
    expect(parseMyBookingRows([{ ...row, check_out: row.check_in }])).toBeNull();
    expect(parseMyBookingRows([{ ...row, cancelled_at: "ayer" }])).toBeNull();
    expect(parseMyBookingRows([row, { id: "x" }])).toBeNull();
  });
});

describe("canCancel (C-02, hoy en Madrid)", () => {
  it("el hoy inyectado es el de Madrid", () => {
    expect(TODAY).toBe("2027-01-10");
  });

  it("se cancela una confirmada que entra mañana o más tarde", () => {
    expect(canCancel({ status: "confirmed", checkIn: "2027-01-11" }, TODAY)).toBe(true);
    expect(canCancel({ status: "confirmed", checkIn: "2028-01-01" }, TODAY)).toBe(true);
  });

  it("no se cancela si entra hoy (aunque en UTC aún sea ayer)", () => {
    expect(canCancel({ status: "confirmed", checkIn: "2027-01-10" }, TODAY)).toBe(false);
  });

  it("no se cancela una pasada ni una ya cancelada", () => {
    expect(canCancel({ status: "confirmed", checkIn: "2027-01-09" }, TODAY)).toBe(false);
    expect(canCancel({ status: "confirmed", checkIn: "2026-12-01" }, TODAY)).toBe(false);
    expect(canCancel({ status: "cancelled", checkIn: "2027-01-20" }, TODAY)).toBe(false);
  });
});

describe("stayPhase", () => {
  it("distingue próxima, en curso, terminada y cancelada", () => {
    expect(stayPhase({ status: "confirmed", checkIn: "2027-01-11", checkOut: "2027-01-12" }, TODAY)).toBe(
      "upcoming",
    );
    expect(stayPhase({ status: "confirmed", checkIn: "2027-01-10", checkOut: "2027-01-12" }, TODAY)).toBe(
      "in-progress",
    );
    expect(stayPhase({ status: "confirmed", checkIn: "2027-01-08", checkOut: "2027-01-11" }, TODAY)).toBe(
      "in-progress",
    );
    // Sale hoy: ya terminada (como V-01, check_out <= hoy).
    expect(stayPhase({ status: "confirmed", checkIn: "2027-01-08", checkOut: "2027-01-10" }, TODAY)).toBe(
      "finished",
    );
    expect(stayPhase({ status: "cancelled", checkIn: "2027-01-20", checkOut: "2027-01-22" }, TODAY)).toBe(
      "cancelled",
    );
  });
});

describe("groupMyBookings", () => {
  const upcomingLate = booking({ id: "u2", checkIn: "2027-03-01", checkOut: "2027-03-04" });
  const upcomingSoon = booking({ id: "u1", checkIn: "2027-01-11", checkOut: "2027-01-13" });
  const startsToday = booking({ id: "p1", checkIn: "2027-01-10", checkOut: "2027-01-12" });
  const longAgo = booking({ id: "p3", checkIn: "2026-06-01", checkOut: "2026-06-05" });
  const lastWeek = booking({ id: "p2", checkIn: "2027-01-02", checkOut: "2027-01-05" });
  const cancelledOld = booking({
    id: "c1",
    checkIn: "2027-02-01",
    status: "cancelled",
    cancelledBy: GUEST_ID,
    cancelledAt: "2027-01-01T09:00:00+00:00",
  });
  const cancelledRecent = booking({
    id: "c2",
    checkIn: "2027-01-20",
    status: "cancelled",
    cancelledBy: HOST_ID,
    cancelledAt: "2027-01-08T09:00:00+00:00",
  });
  const cancelledFutureStay = booking({
    id: "c3",
    checkIn: "2027-05-01",
    status: "cancelled",
    cancelledBy: null,
    cancelledAt: "2027-01-01T09:00:00+00:00",
  });
  const input = [
    longAgo,
    cancelledOld,
    upcomingLate,
    startsToday,
    cancelledRecent,
    upcomingSoon,
    lastWeek,
    cancelledFutureStay,
  ];

  it("clasifica y ordena cada grupo", () => {
    const groups = groupMyBookings(input, TODAY);
    // Próximas: entrada ascendente.
    expect(groups.upcoming.map((b) => b.id)).toEqual(["u1", "u2"]);
    // En curso / pasadas: la que empieza hoy va aquí, las más recientes primero.
    expect(groups.past.map((b) => b.id)).toEqual(["p1", "p2", "p3"]);
    // Canceladas: las canceladas más recientemente primero; a igual fecha de
    // cancelación, la de entrada más tardía primero.
    expect(groups.cancelled.map((b) => b.id)).toEqual(["c2", "c3", "c1"]);
  });

  it("una cancelada futura nunca cuenta como próxima", () => {
    const groups = groupMyBookings([cancelledFutureStay], TODAY);
    expect(groups.upcoming).toEqual([]);
    expect(groups.cancelled).toEqual([cancelledFutureStay]);
  });

  it("las canceladas sin fecha de cancelación van al final", () => {
    const noDate = booking({ id: "c0", status: "cancelled", cancelledAt: null });
    const groups = groupMyBookings([noDate, cancelledOld], TODAY);
    expect(groups.cancelled.map((b) => b.id)).toEqual(["c1", "c0"]);
  });

  it("no modifica la entrada", () => {
    const copy = [...input];
    groupMyBookings(input, TODAY);
    expect(input).toEqual(copy);
  });
});

describe("cancellationLabel", () => {
  it("por ti, por el anfitrión o sin atribuir", () => {
    expect(cancellationLabel(GUEST_ID, GUEST_ID)).toBe("Cancelada por ti");
    expect(cancellationLabel(HOST_ID, GUEST_ID)).toBe("Cancelada por el anfitrión");
    expect(cancellationLabel(null, GUEST_ID)).toBe("Cancelada");
  });
});

describe("formatCancellationDate", () => {
  it("usa el día de Madrid", () => {
    // 23:30 UTC del 9 de enero ya es 10 de enero en Madrid.
    expect(formatCancellationDate("2027-01-09T23:30:00+00:00")).toMatch(/^10 ene 2027$/);
    expect(formatCancellationDate("2027-01-05T10:11:12.345678+00:00")).toMatch(/^5 ene 2027$/);
  });

  it("devuelve null sin fecha o con una fecha inválida", () => {
    expect(formatCancellationDate(null)).toBeNull();
    expect(formatCancellationDate("ayer")).toBeNull();
  });
});

describe("bookingStatusText", () => {
  it("estado de las confirmadas según la fase", () => {
    expect(bookingStatusText(booking({ id: "a", checkIn: "2027-01-11" }), TODAY, GUEST_ID)).toBe(
      "Confirmada",
    );
    expect(
      bookingStatusText(booking({ id: "a", checkIn: "2027-01-10", checkOut: "2027-01-12" }), TODAY, GUEST_ID),
    ).toBe("En curso");
    expect(
      bookingStatusText(booking({ id: "a", checkIn: "2027-01-05", checkOut: "2027-01-08" }), TODAY, GUEST_ID),
    ).toBe("Terminada");
  });

  it("canceladas: quién y cuándo", () => {
    const cancelled = booking({
      id: "a",
      status: "cancelled",
      cancelledBy: GUEST_ID,
      cancelledAt: "2027-01-05T10:00:00+00:00",
    });
    expect(bookingStatusText(cancelled, TODAY, GUEST_ID)).toMatch(/^Cancelada por ti el 5 ene 2027$/);
    expect(bookingStatusText({ ...cancelled, cancelledBy: HOST_ID }, TODAY, GUEST_ID)).toMatch(
      /^Cancelada por el anfitrión el 5 ene 2027$/,
    );
    expect(
      bookingStatusText({ ...cancelled, cancelledBy: null, cancelledAt: null }, TODAY, GUEST_ID),
    ).toBe("Cancelada");
  });
});

describe("stayRangeLabel", () => {
  it("fechas de entrada y salida legibles", () => {
    expect(stayRangeLabel("2027-01-15", "2027-01-18")).toMatch(/^del .*15 ene 2027 al .*18 ene 2027$/);
  });
});

describe("T10: punto de vista del anfitrión", () => {
  const OTHER_ID = "99999999-9999-9999-9999-999999999999";
  const hostViewer = { role: "host", guestId: GUEST_ID } as const;

  it("cancellationLabel: por ti, por el inquilino, o sin atribuir", () => {
    expect(cancellationLabel(HOST_ID, HOST_ID, hostViewer)).toBe("Cancelada por ti");
    expect(cancellationLabel(GUEST_ID, HOST_ID, hostViewer)).toBe("Cancelada por el inquilino");
    expect(cancellationLabel(null, HOST_ID, hostViewer)).toBe("Cancelada");
    // C-01 solo permite al inquilino o al anfitrión: otro id no se atribuye.
    expect(cancellationLabel(OTHER_ID, HOST_ID, hostViewer)).toBe("Cancelada");
  });

  it("cancellationLabel: el inquilino sigue viendo «Cancelada por el anfitrión»", () => {
    expect(cancellationLabel(HOST_ID, GUEST_ID, { role: "guest" })).toBe("Cancelada por el anfitrión");
    expect(cancellationLabel(HOST_ID, GUEST_ID)).toBe("Cancelada por el anfitrión");
  });

  it("bookingStatusText con el anfitrión", () => {
    const cancelled = booking({
      id: "a",
      status: "cancelled",
      cancelledBy: HOST_ID,
      cancelledAt: "2027-01-05T10:00:00+00:00",
    });
    expect(bookingStatusText(cancelled, TODAY, HOST_ID, hostViewer)).toBe("Cancelada por ti el 5 ene 2027");
    expect(bookingStatusText({ ...cancelled, cancelledBy: GUEST_ID }, TODAY, HOST_ID, hostViewer)).toBe(
      "Cancelada por el inquilino el 5 ene 2027",
    );
    expect(
      bookingStatusText({ ...cancelled, cancelledBy: OTHER_ID, cancelledAt: null }, TODAY, HOST_ID, hostViewer),
    ).toBe("Cancelada");
    expect(bookingStatusText(booking({ id: "b" }), TODAY, HOST_ID, hostViewer)).toBe("Confirmada");
  });

  it("groupMyBookings conserva los datos extra de cada reserva (genérica)", () => {
    const withGuest = { ...booking({ id: "x" }), guestId: GUEST_ID, guestName: "Gema" };
    const groups = groupMyBookings([withGuest], TODAY);
    expect(groups.upcoming[0]?.guestName).toBe("Gema");
  });
});
