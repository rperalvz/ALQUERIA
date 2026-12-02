import { describe, expect, it } from "vitest";

import {
  HOST_BOOKINGS_SELECT,
  UNKNOWN_GUEST_NAME,
  parseHostBookingRows,
  parseHostHouseRows,
  parseHouseFilter,
  withGuestNames,
  type HostBookingRow,
} from "@/lib/bookings/host-bookings";

const H1 = "a1000000-0000-0000-0000-000000000001";
const H2 = "a1000000-0000-0000-0000-000000000002";
const GUEST_ID = "33333333-3333-3333-3333-333333333333";
const GUEST2_ID = "44444444-4444-4444-4444-444444444444";

const row = {
  id: "b0000000-0000-0000-0000-000000000001",
  house_id: H1,
  guest_id: GUEST_ID,
  check_in: "2027-01-15",
  check_out: "2027-01-18",
  guests: 2,
  total_price: 300,
  status: "confirmed",
  cancelled_by: null,
  cancelled_at: null,
  houses: { title: "Casa del Olivo", province: "Teruel", house_photos: [] },
};

describe("HOST_BOOKINGS_SELECT", () => {
  it("añade el inquilino a las columnas de «Mis reservas», sin leer profiles (P-01)", () => {
    expect(HOST_BOOKINGS_SELECT).toContain("guest_id");
    expect(HOST_BOOKINGS_SELECT).toContain("houses(");
    expect(HOST_BOOKINGS_SELECT).not.toContain("profiles");
  });
});

describe("parseHostHouseRows", () => {
  it("convierte las casas y rechaza un formato inesperado", () => {
    expect(parseHostHouseRows([{ id: H1, title: "Casa" }])).toEqual([{ id: H1, title: "Casa" }]);
    expect(parseHostHouseRows([])).toEqual([]);
    expect(parseHostHouseRows(null)).toBeNull();
    expect(parseHostHouseRows([{ id: H1 }])).toBeNull();
  });
});

describe("parseHostBookingRows", () => {
  it("convierte las filas con el inquilino", () => {
    expect(parseHostBookingRows([row], new Set([H1]))).toEqual([
      expect.objectContaining({
        id: row.id,
        houseId: H1,
        guestId: GUEST_ID,
        nights: 3,
        totalCents: 30_000,
        houseTitle: "Casa del Olivo",
      }),
    ]);
  });

  it("el anfitrión solo ve reservas de sus casas: una fila de otra casa es un error", () => {
    expect(parseHostBookingRows([row, { ...row, house_id: H2 }], new Set([H1]))).toBeNull();
  });

  it("fila malformada (sin inquilino, fechas inválidas) → null", () => {
    expect(parseHostBookingRows([{ ...row, guest_id: null }], new Set([H1]))).toBeNull();
    expect(parseHostBookingRows([{ ...row, check_out: row.check_in }], new Set([H1]))).toBeNull();
    expect(parseHostBookingRows(null, new Set([H1]))).toBeNull();
  });
});

describe("withGuestNames", () => {
  const [booking] = parseHostBookingRows([row], new Set([H1])) as HostBookingRow[];
  const other = { ...(booking as HostBookingRow), id: "b2", guestId: GUEST2_ID };

  it("pone el nombre de cada inquilino", () => {
    const names = new Map([
      [GUEST_ID, "Gema Guest"],
      [GUEST2_ID, "Gil Guest"],
    ]);
    expect(withGuestNames([booking as HostBookingRow, other], names).map((b) => b.guestName)).toEqual([
      "Gema Guest",
      "Gil Guest",
    ]);
  });

  it("si no se puede leer o falta, «Inquilino» (nunca un error)", () => {
    expect(withGuestNames([booking as HostBookingRow], null)[0]?.guestName).toBe(UNKNOWN_GUEST_NAME);
    expect(withGuestNames([booking as HostBookingRow], new Map())[0]?.guestName).toBe("Inquilino");
    expect(withGuestNames([booking as HostBookingRow], new Map([[GUEST_ID, "  "]]))[0]?.guestName).toBe(
      "Inquilino",
    );
  });
});

describe("parseHouseFilter (D-03)", () => {
  it("sin parámetro o vacío: todas las casas", () => {
    expect(parseHouseFilter(undefined)).toEqual({ kind: "all" });
    expect(parseHouseFilter("")).toEqual({ kind: "all" });
  });

  it("un UUID es una casa (la consulta comprueba que es suya)", () => {
    expect(parseHouseFilter(H1)).toEqual({ kind: "house", houseId: H1 });
  });

  it("cualquier otra cosa es inválida", () => {
    expect(parseHouseFilter("abc")).toEqual({ kind: "invalid" });
    expect(parseHouseFilter([H1, H2])).toEqual({ kind: "invalid" });
    expect(parseHouseFilter(` ${H1}`)).toEqual({ kind: "invalid" });
  });
});
