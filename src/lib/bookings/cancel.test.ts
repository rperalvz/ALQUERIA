import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import type { BookingUser } from "@/lib/bookings/access";
import {
  cancelBooking,
  cancelledNoticePath,
  parseCancelledParam,
} from "@/lib/bookings/cancel";
import { CANCEL_MESSAGES } from "@/lib/bookings/errors";

type Result = Readonly<{ data: unknown; error: { code?: string; message: string } | null }>;

/**
 * Cliente de Supabase falso: responde a la lectura de la reserva y al RPC
 * `cancel_booking`, y registra todo lo que se le pide. No tiene `update`: si
 * la lógica intentara un UPDATE directo (C-05), el test fallaría.
 */
function fakeClient(read: Result, rpc: Result = ok(null)) {
  const calls: unknown[][] = [];
  const rpcCalls: unknown[][] = [];
  const filters = {
    eq(column: string, value: unknown) {
      calls.push(["eq", column, value]);
      return filters;
    },
    maybeSingle: () => Promise.resolve(read),
  };
  const client = {
    from(table: string) {
      calls.push(["from", table]);
      return {
        select: (columns: string) => {
          calls.push(["select", columns]);
          return filters;
        },
      };
    },
    rpc(fn: string, args: unknown) {
      rpcCalls.push([fn, args]);
      return Promise.resolve(rpc);
    },
  };
  return { client: client as unknown as SupabaseClient, calls, rpcCalls };
}

function ok(data: unknown): Result {
  return { data, error: null };
}

function dbError(code: string, message: string): Result {
  return { data: null, error: { code, message } };
}

const BOOKING_ID = "b0000000-0000-0000-0000-000000000001";
const GUEST: BookingUser = { id: "33333333-3333-3333-3333-333333333333", role: "guest" };
const HOST: BookingUser = { id: "11111111-1111-1111-1111-111111111111", role: "host" };
// 23:30 UTC del 9 de enero = 10 de enero en Madrid.
const NOW = new Date("2027-01-09T23:30:00Z");

const futureRow = { id: BOOKING_ID, status: "confirmed", check_in: "2027-01-11" };

describe("cancelBooking", () => {
  it("cancela una reserva propia futura con el RPC cancel_booking (nunca UPDATE, C-05)", async () => {
    const { client, calls, rpcCalls } = fakeClient(ok(futureRow), ok({ id: BOOKING_ID }));
    const result = await cancelBooking({ supabase: client, user: GUEST, now: NOW }, { bookingId: BOOKING_ID });

    expect(result).toEqual({ status: "success", bookingId: BOOKING_ID });
    expect(rpcCalls).toEqual([["cancel_booking", { booking_id: BOOKING_ID }]]);
    // C-01: la comprobación previa busca la reserva entre las del usuario.
    expect(calls).toContainEqual(["from", "bookings"]);
    expect(calls).toContainEqual(["eq", "id", BOOKING_ID]);
    expect(calls).toContainEqual(["eq", "guest_id", GUEST.id]);
  });

  it("un id con espacios no es válido y no se envía", async () => {
    const { client, rpcCalls } = fakeClient(ok(futureRow));
    const result = await cancelBooking(
      { supabase: client, user: GUEST, now: NOW },
      { bookingId: ` ${BOOKING_ID} ` },
    );
    expect(result).toEqual({ status: "error", message: CANCEL_MESSAGES.notFound });
    expect(rpcCalls).toEqual([]);
  });

  describe("D-03: no toca la base de datos si el id no es válido", () => {
    for (const bookingId of [undefined, "", "abc", 42, `${BOOKING_ID}x`, [BOOKING_ID]]) {
      it(`id ${JSON.stringify(bookingId)}`, async () => {
        const { client, calls, rpcCalls } = fakeClient(ok(futureRow));
        const result = await cancelBooking({ supabase: client, user: GUEST, now: NOW }, { bookingId });
        expect(result).toEqual({ status: "error", message: CANCEL_MESSAGES.notFound });
        expect(calls).toEqual([]);
        expect(rpcCalls).toEqual([]);
      });
    }
  });

  describe("sesión y rol comprobados en el servidor", () => {
    it("sin sesión no consulta ni cancela", async () => {
      const { client, calls, rpcCalls } = fakeClient(ok(futureRow));
      const result = await cancelBooking({ supabase: client, user: null, now: NOW }, { bookingId: BOOKING_ID });
      expect(result).toEqual({ status: "error", message: CANCEL_MESSAGES.signInRequired });
      expect(calls).toEqual([]);
      expect(rpcCalls).toEqual([]);
    });

    it("un anfitrión no cancela desde «Mis reservas» (su panel es T10)", async () => {
      const { client, calls, rpcCalls } = fakeClient(ok(futureRow));
      const result = await cancelBooking({ supabase: client, user: HOST, now: NOW }, { bookingId: BOOKING_ID });
      expect(result).toEqual({ status: "error", message: CANCEL_MESSAGES.onlyGuests });
      expect(calls).toEqual([]);
      expect(rpcCalls).toEqual([]);
    });
  });

  describe("C-01 y C-02: comprobación previa (sin llamar al RPC)", () => {
    it("C-01: reserva ajena o inexistente (no aparece entre las suyas)", async () => {
      const { client, rpcCalls } = fakeClient(ok(null));
      const result = await cancelBooking({ supabase: client, user: GUEST, now: NOW }, { bookingId: BOOKING_ID });
      expect(result).toEqual({ status: "error", message: CANCEL_MESSAGES.notFound });
      expect(rpcCalls).toEqual([]);
    });

    it("C-02: ya cancelada", async () => {
      const { client, rpcCalls } = fakeClient(ok({ ...futureRow, status: "cancelled" }));
      const result = await cancelBooking({ supabase: client, user: GUEST, now: NOW }, { bookingId: BOOKING_ID });
      expect(result).toEqual({ status: "error", message: CANCEL_MESSAGES.alreadyCancelled });
      expect(rpcCalls).toEqual([]);
    });

    it("C-02: empieza hoy en Madrid (en UTC aún es ayer)", async () => {
      const { client, rpcCalls } = fakeClient(ok({ ...futureRow, check_in: "2027-01-10" }));
      const result = await cancelBooking({ supabase: client, user: GUEST, now: NOW }, { bookingId: BOOKING_ID });
      expect(result).toEqual({ status: "error", message: CANCEL_MESSAGES.alreadyStarted });
      expect(rpcCalls).toEqual([]);
    });

    it("C-02: reserva pasada", async () => {
      const { client, rpcCalls } = fakeClient(ok({ ...futureRow, check_in: "2026-12-01" }));
      const result = await cancelBooking({ supabase: client, user: GUEST, now: NOW }, { bookingId: BOOKING_ID });
      expect(result).toEqual({ status: "error", message: CANCEL_MESSAGES.alreadyStarted });
      expect(rpcCalls).toEqual([]);
    });

    it("C-02: entra mañana → sí se cancela", async () => {
      const { client, rpcCalls } = fakeClient(ok({ ...futureRow, check_in: "2027-01-11" }));
      const result = await cancelBooking({ supabase: client, user: GUEST, now: NOW }, { bookingId: BOOKING_ID });
      expect(result.status).toBe("success");
      expect(rpcCalls).toHaveLength(1);
    });

    it("fallo de la lectura o fila malformada", async () => {
      for (const [read, message] of [
        [dbError("XX000", "boom"), CANCEL_MESSAGES.generic],
        [dbError("PGRST301", "JWT expired"), CANCEL_MESSAGES.sessionExpired],
        [ok({ id: BOOKING_ID, status: "pending", check_in: "2027-01-11" }), CANCEL_MESSAGES.generic],
        [ok({ id: BOOKING_ID }), CANCEL_MESSAGES.generic],
      ] as const) {
        const { client, rpcCalls } = fakeClient(read);
        const result = await cancelBooking({ supabase: client, user: GUEST, now: NOW }, { bookingId: BOOKING_ID });
        expect(result).toEqual({ status: "error", message });
        expect(rpcCalls).toEqual([]);
      }
    });
  });

  describe("traduce los errores de cancel_booking", () => {
    const run = async (rpc: Result) => {
      const { client } = fakeClient(ok(futureRow), rpc);
      return cancelBooking({ supabase: client, user: GUEST, now: NOW }, { bookingId: BOOKING_ID });
    };

    it.each([
      ["28000", "Debes iniciar sesión para cancelar una reserva", CANCEL_MESSAGES.signInRequired],
      ["P0002", "La reserva no existe", CANCEL_MESSAGES.notFound],
      ["42501", "No tienes permiso para cancelar esta reserva", CANCEL_MESSAGES.forbidden],
      ["55000", "La reserva ya está cancelada", CANCEL_MESSAGES.alreadyCancelled],
      [
        "55000",
        "Solo se pueden cancelar reservas cuya fecha de entrada sea posterior a hoy",
        CANCEL_MESSAGES.alreadyStarted,
      ],
      ["PGRST301", "JWT expired", CANCEL_MESSAGES.sessionExpired],
      ["PGRST303", "JWT invalid", CANCEL_MESSAGES.sessionExpired],
      ["XX000", "internal error", CANCEL_MESSAGES.generic],
    ])("%s %s", async (code, message, expected) => {
      expect(await run(dbError(code, message))).toEqual({ status: "error", message: expected });
    });
  });
});

describe("aviso tras cancelar", () => {
  it("cancelledNoticePath vuelve a «Mis reservas» con la reserva cancelada", () => {
    expect(cancelledNoticePath(BOOKING_ID)).toBe(`/mis-reservas?cancelada=${BOOKING_ID}`);
  });

  it("parseCancelledParam solo acepta un UUID", () => {
    expect(parseCancelledParam(BOOKING_ID)).toBe(BOOKING_ID);
    expect(parseCancelledParam(undefined)).toBeNull();
    expect(parseCancelledParam("abc")).toBeNull();
    expect(parseCancelledParam([BOOKING_ID, BOOKING_ID])).toBeNull();
  });
});
