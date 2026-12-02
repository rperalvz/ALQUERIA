import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { INVALID_FORM_MESSAGE } from "@/lib/auth/form-state";
import type { BookingUser } from "@/lib/bookings/access";
import { createBooking, parseCreatedBooking, type RawBookingForm } from "@/lib/bookings/create";
import { BOOKING_MESSAGES } from "@/lib/bookings/errors";

type Result = Readonly<{ data: unknown; error: { code?: string; message: string } | null }>;

/**
 * Cliente de Supabase falso: responde a la lectura de la casa y al INSERT de
 * la reserva, y registra lo que se envía.
 */
function fakeClient(house: Result, insert: Result = ok(null)) {
  const calls: unknown[][] = [];
  const inserts: unknown[] = [];
  const client = {
    from(table: string) {
      calls.push(["from", table]);
      if (table === "houses") {
        return {
          select: (columns: string) => {
            calls.push(["select", columns]);
            return {
              eq: (column: string, value: unknown) => {
                calls.push(["eq", column, value]);
                return { maybeSingle: () => Promise.resolve(house) };
              },
            };
          },
        };
      }
      return {
        insert: (payload: unknown) => {
          inserts.push(payload);
          return {
            select: (columns: string) => {
              calls.push(["select", columns]);
              return { single: () => Promise.resolve(insert) };
            },
          };
        },
      };
    },
  };
  return { client: client as unknown as SupabaseClient, calls, inserts };
}

function ok(data: unknown): Result {
  return { data, error: null };
}

function dbError(code: string, message: string): Result {
  return { data: null, error: { code, message } };
}

const HOUSE_ID = "f6eb4baa-d138-4540-823c-19956308bd60";
const HOST: BookingUser = { id: "11111111-1111-1111-1111-111111111111", role: "host" };
const GUEST: BookingUser = { id: "33333333-3333-3333-3333-333333333333", role: "guest" };
// 23:30 UTC del 9 de enero = 10 de enero en Madrid.
const NOW = new Date("2027-01-09T23:30:00Z");

const houseRow = { id: HOUSE_ID, host_id: HOST.id, max_guests: 4 };
const createdRow = {
  id: "b0000000-0000-0000-0000-000000000001",
  check_in: "2027-01-15",
  check_out: "2027-01-18",
  guests: 2,
  total_price: 256.5,
};

const form: RawBookingForm = {
  houseId: HOUSE_ID,
  checkIn: "2027-01-15",
  checkOut: "2027-01-18",
  guests: "2",
  // Un cliente malicioso puede añadir campos: se ignoran.
};

describe("createBooking", () => {
  it("crea la reserva y devuelve el total calculado por la base de datos", async () => {
    const { client, inserts } = fakeClient(ok(houseRow), ok(createdRow));
    const result = await createBooking({ supabase: client, user: GUEST, now: NOW }, form);

    expect(result).toEqual({
      status: "success",
      booking: {
        id: createdRow.id,
        checkIn: "2027-01-15",
        checkOut: "2027-01-18",
        guests: 2,
        nights: 3,
        totalCents: 25_650,
      },
    });
    expect(inserts).toHaveLength(1);
  });

  it("R-04: no envía total_price, guest_id ni status (aunque el formulario los traiga)", async () => {
    const { client, inserts } = fakeClient(ok(houseRow), ok(createdRow));
    const tampered = {
      ...form,
      total_price: "1",
      totalPrice: "1",
      guest_id: HOST.id,
      status: "cancelled",
    } as RawBookingForm;
    await createBooking({ supabase: client, user: GUEST, now: NOW }, tampered);

    expect(inserts).toEqual([
      { house_id: HOUSE_ID, check_in: "2027-01-15", check_out: "2027-01-18", guests: 2 },
    ]);
  });

  it("lee max_guests y host_id de la casa en la base de datos", async () => {
    const { client, calls } = fakeClient(ok(houseRow), ok(createdRow));
    await createBooking({ supabase: client, user: GUEST, now: NOW }, form);
    expect(calls).toContainEqual(["from", "houses"]);
    expect(calls).toContainEqual(["eq", "id", HOUSE_ID]);
  });

  describe("no inserta si la validación falla", () => {
    it("id de casa inválido", async () => {
      const { client, calls, inserts } = fakeClient(ok(houseRow));
      const result = await createBooking(
        { supabase: client, user: GUEST, now: NOW },
        { ...form, houseId: "abc" },
      );
      expect(result).toMatchObject({ status: "error", message: BOOKING_MESSAGES.houseNotFound });
      expect(calls).toEqual([]);
      expect(inserts).toEqual([]);
    });

    it("R-02: entrada anterior a hoy en Madrid", async () => {
      const { client, inserts } = fakeClient(ok(houseRow));
      const result = await createBooking(
        { supabase: client, user: GUEST, now: NOW },
        { ...form, checkIn: "2027-01-09", checkOut: "2027-01-12" },
      );
      expect(result).toEqual({
        status: "error",
        message: INVALID_FORM_MESSAGE,
        fieldErrors: { checkIn: "La fecha de entrada no puede ser anterior a hoy." },
      });
      expect(inserts).toEqual([]);
    });

    it("R-02: salida no posterior a la entrada", async () => {
      const { client, inserts } = fakeClient(ok(houseRow));
      const result = await createBooking(
        { supabase: client, user: GUEST, now: NOW },
        { ...form, checkOut: form.checkIn },
      );
      expect(result).toMatchObject({
        status: "error",
        fieldErrors: { checkOut: "La fecha de salida debe ser posterior a la de entrada." },
      });
      expect(inserts).toEqual([]);
    });

    it("R-03: más huéspedes que el max_guests de la base de datos", async () => {
      const { client, inserts } = fakeClient(ok({ ...houseRow, max_guests: 2 }));
      const result = await createBooking(
        { supabase: client, user: GUEST, now: NOW },
        { ...form, guests: "3", maxGuests: "10" } as RawBookingForm,
      );
      expect(result).toMatchObject({
        status: "error",
        fieldErrors: { guests: "El número de huéspedes debe estar entre 1 y 2 para esta casa." },
      });
      expect(inserts).toEqual([]);
    });

    it("R-03: huéspedes no entero", async () => {
      const { client, inserts } = fakeClient(ok(houseRow));
      const result = await createBooking(
        { supabase: client, user: GUEST, now: NOW },
        { ...form, guests: "1.5" },
      );
      expect(result).toMatchObject({ status: "error", fieldErrors: { guests: expect.any(String) } });
      expect(inserts).toEqual([]);
    });
  });

  describe("R-05 / R-06: permisos comprobados en el servidor", () => {
    it("sin sesión no consulta ni inserta", async () => {
      const { client, calls, inserts } = fakeClient(ok(houseRow));
      const result = await createBooking({ supabase: client, user: null, now: NOW }, form);
      expect(result).toMatchObject({ status: "error", message: BOOKING_MESSAGES.signInRequired });
      expect(calls).toEqual([]);
      expect(inserts).toEqual([]);
    });

    it("R-06: un anfitrión no reserva (ni casas ajenas)", async () => {
      const { client, inserts } = fakeClient(ok({ ...houseRow, host_id: "otro-host" }));
      const result = await createBooking({ supabase: client, user: HOST, now: NOW }, form);
      expect(result).toMatchObject({ status: "error", message: BOOKING_MESSAGES.hostCannotBook });
      expect(inserts).toEqual([]);
    });

    it("R-05: nadie reserva su propia casa", async () => {
      const ownerGuest: BookingUser = { id: HOST.id, role: "guest" };
      const { client, inserts } = fakeClient(ok(houseRow));
      const result = await createBooking({ supabase: client, user: ownerGuest, now: NOW }, form);
      expect(result).toMatchObject({ status: "error", message: BOOKING_MESSAGES.ownHouse });
      expect(inserts).toEqual([]);
    });
  });

  describe("errores al leer la casa", () => {
    it("casa inexistente", async () => {
      const { client, inserts } = fakeClient(ok(null));
      const result = await createBooking({ supabase: client, user: GUEST, now: NOW }, form);
      expect(result).toMatchObject({ status: "error", message: BOOKING_MESSAGES.houseNotFound });
      expect(inserts).toEqual([]);
    });

    it("fallo de la consulta o fila malformada", async () => {
      for (const house of [dbError("XX000", "boom"), ok({ id: HOUSE_ID })]) {
        const { client, inserts } = fakeClient(house);
        const result = await createBooking({ supabase: client, user: GUEST, now: NOW }, form);
        expect(result).toMatchObject({ status: "error", message: BOOKING_MESSAGES.houseLoadFailed });
        expect(inserts).toEqual([]);
      }
    });
  });

  describe("traduce los errores de la base de datos al insertar", () => {
    const run = async (insert: Result) => {
      const { client } = fakeClient(ok(houseRow), insert);
      return createBooking({ supabase: client, user: GUEST, now: NOW }, form);
    };

    it("R-01: solape con una reserva confirmada", async () => {
      expect(
        await run(dbError("23P01", 'conflicting key value violates exclusion constraint "bookings_no_overlap"')),
      ).toEqual({ status: "error", message: BOOKING_MESSAGES.overlap, fieldErrors: {} });
    });

    it("R-03: capacidad (campo huéspedes)", async () => {
      expect(
        await run(dbError("23514", "El número de huéspedes debe estar entre 1 y 4 para esta casa")),
      ).toEqual({
        status: "error",
        message: INVALID_FORM_MESSAGE,
        fieldErrors: { guests: "El número de huéspedes debe estar entre 1 y 4 para esta casa." },
      });
    });

    it("R-02: fecha pasada (campo entrada)", async () => {
      expect(
        await run(dbError("23514", "La fecha de entrada no puede ser anterior a hoy")),
      ).toMatchObject({ fieldErrors: { checkIn: BOOKING_MESSAGES.checkInPast } });
    });

    it("R-05/R-06: RLS", async () => {
      expect(
        await run(dbError("42501", 'new row violates row-level security policy for table "bookings"')),
      ).toMatchObject({ message: BOOKING_MESSAGES.forbidden });
    });

    it("casa borrada entre la lectura y el INSERT", async () => {
      expect(await run(dbError("23503", "La casa no existe"))).toMatchObject({
        message: BOOKING_MESSAGES.houseNotFound,
      });
    });

    it("error desconocido: mensaje genérico", async () => {
      expect(await run(dbError("XX000", "boom"))).toMatchObject({
        message: BOOKING_MESSAGES.generic,
      });
    });

    it("reserva creada pero fila devuelta ilegible: no invita a repetirla", async () => {
      expect(await run(ok({ id: "x" }))).toMatchObject({
        status: "error",
        message: BOOKING_MESSAGES.createdWithoutSummary,
      });
    });
  });
});

describe("parseCreatedBooking", () => {
  it("acepta total_price como texto (numeric) y calcula las noches", () => {
    expect(parseCreatedBooking({ ...createdRow, total_price: "256.50" })).toMatchObject({
      nights: 3,
      totalCents: 25_650,
    });
  });

  it("rechaza filas incompletas o con fechas incoherentes", () => {
    expect(parseCreatedBooking(null)).toBeNull();
    expect(parseCreatedBooking({ ...createdRow, total_price: null })).toBeNull();
    expect(parseCreatedBooking({ ...createdRow, check_out: createdRow.check_in })).toBeNull();
  });
});
