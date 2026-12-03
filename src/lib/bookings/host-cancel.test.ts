import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import type { BookingUser } from "@/lib/bookings/access";
import { HOST_CANCEL_MESSAGES } from "@/lib/bookings/errors";
import {
  HOST_CANCEL_CHECK_SELECT,
  cancelHostBooking,
  hostCancelledNoticePath,
} from "@/lib/bookings/host-cancel";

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
const HOST: BookingUser = { id: "11111111-1111-1111-1111-111111111111", role: "host" };
const OTHER_HOST_ID = "22222222-2222-2222-2222-222222222222";
const GUEST: BookingUser = { id: "33333333-3333-3333-3333-333333333333", role: "guest" };
// 23:30 UTC del 9 de enero = 10 de enero en Madrid.
const NOW = new Date("2027-01-09T23:30:00Z");

const futureRow = {
  id: BOOKING_ID,
  status: "confirmed",
  check_in: "2027-01-11",
  houses: { host_id: HOST.id },
};

function run(read: Result, user: BookingUser | null = HOST, rpc?: Result) {
  const fake = fakeClient(read, rpc);
  return {
    ...fake,
    result: cancelHostBooking({ supabase: fake.client, user, now: NOW }, { bookingId: BOOKING_ID }),
  };
}

describe("cancelHostBooking", () => {
  it("C-01: cancela una reserva futura de su casa con el RPC cancel_booking (nunca UPDATE, C-05)", async () => {
    const { result, calls, rpcCalls } = run(ok(futureRow), HOST, ok({ id: BOOKING_ID }));

    expect(await result).toEqual({ status: "success", bookingId: BOOKING_ID });
    expect(rpcCalls).toEqual([["cancel_booking", { booking_id: BOOKING_ID }]]);
    // La comprobación previa busca la reserva entre las de sus casas.
    expect(calls).toEqual([
      ["from", "bookings"],
      ["select", HOST_CANCEL_CHECK_SELECT],
      ["eq", "id", BOOKING_ID],
      ["eq", "houses.host_id", HOST.id],
    ]);
    expect(HOST_CANCEL_CHECK_SELECT).toContain("houses!inner(host_id)");
  });

  describe("D-03: no toca la base de datos si el id no es válido", () => {
    for (const bookingId of [undefined, "", "abc", 42, ` ${BOOKING_ID} `, [BOOKING_ID]]) {
      it(`id ${JSON.stringify(bookingId)}`, async () => {
        const { client, calls, rpcCalls } = fakeClient(ok(futureRow));
        const result = cancelHostBooking({ supabase: client, user: HOST, now: NOW }, { bookingId });
        expect(await result).toEqual({ status: "error", message: HOST_CANCEL_MESSAGES.notFound });
        expect(calls).toEqual([]);
        expect(rpcCalls).toEqual([]);
      });
    }
  });

  describe("sesión y rol comprobados en el servidor", () => {
    it("sin sesión no consulta ni cancela", async () => {
      const { result, calls, rpcCalls } = run(ok(futureRow), null);
      expect(await result).toEqual({ status: "error", message: HOST_CANCEL_MESSAGES.signInRequired });
      expect(calls).toEqual([]);
      expect(rpcCalls).toEqual([]);
    });

    it("un inquilino que llama a la action recibe un rechazo claro", async () => {
      const { result, calls, rpcCalls } = run(ok(futureRow), GUEST);
      expect(await result).toEqual({ status: "error", message: HOST_CANCEL_MESSAGES.onlyHosts });
      expect(calls).toEqual([]);
      expect(rpcCalls).toEqual([]);
    });
  });

  describe("C-01 y C-02: comprobación previa (sin llamar al RPC)", () => {
    it("C-01: reserva de una casa ajena o inexistente (no aparece entre las de sus casas)", async () => {
      const { result, rpcCalls } = run(ok(null));
      expect(await result).toEqual({ status: "error", message: HOST_CANCEL_MESSAGES.notFound });
      expect(rpcCalls).toEqual([]);
    });

    it("C-01: defensa en profundidad si la fila llega con otro anfitrión", async () => {
      const { result, rpcCalls } = run(ok({ ...futureRow, houses: { host_id: OTHER_HOST_ID } }));
      expect(await result).toEqual({ status: "error", message: HOST_CANCEL_MESSAGES.notFound });
      expect(rpcCalls).toEqual([]);
    });

    it("C-02: ya cancelada", async () => {
      const { result, rpcCalls } = run(ok({ ...futureRow, status: "cancelled" }));
      expect(await result).toEqual({ status: "error", message: HOST_CANCEL_MESSAGES.alreadyCancelled });
      expect(rpcCalls).toEqual([]);
    });

    it("C-02: empieza hoy en Madrid (en UTC aún es ayer)", async () => {
      const { result, rpcCalls } = run(ok({ ...futureRow, check_in: "2027-01-10" }));
      expect(await result).toEqual({ status: "error", message: HOST_CANCEL_MESSAGES.alreadyStarted });
      expect(rpcCalls).toEqual([]);
    });

    it("C-02: reserva pasada", async () => {
      const { result, rpcCalls } = run(ok({ ...futureRow, check_in: "2026-12-01" }));
      expect(await result).toEqual({ status: "error", message: HOST_CANCEL_MESSAGES.alreadyStarted });
      expect(rpcCalls).toEqual([]);
    });

    it("C-02: entra mañana → sí se cancela", async () => {
      const { result, rpcCalls } = run(ok(futureRow));
      expect((await result).status).toBe("success");
      expect(rpcCalls).toHaveLength(1);
    });

    it("fallo de la lectura o fila malformada", async () => {
      for (const [read, message] of [
        [dbError("XX000", "boom"), HOST_CANCEL_MESSAGES.generic],
        [dbError("PGRST301", "JWT expired"), HOST_CANCEL_MESSAGES.sessionExpired],
        [ok({ ...futureRow, status: "pending" }), HOST_CANCEL_MESSAGES.generic],
        [ok({ ...futureRow, houses: null }), HOST_CANCEL_MESSAGES.generic],
        [ok({ id: BOOKING_ID }), HOST_CANCEL_MESSAGES.generic],
      ] as const) {
        const { result, rpcCalls } = run(read);
        expect(await result).toEqual({ status: "error", message });
        expect(rpcCalls).toEqual([]);
      }
    });
  });

  describe("traduce los errores de cancel_booking", () => {
    it.each([
      ["28000", "Debes iniciar sesión para cancelar una reserva", HOST_CANCEL_MESSAGES.signInRequired],
      ["P0002", "La reserva no existe", HOST_CANCEL_MESSAGES.notFound],
      ["42501", "No tienes permiso para cancelar esta reserva", HOST_CANCEL_MESSAGES.forbidden],
      ["55000", "La reserva ya está cancelada", HOST_CANCEL_MESSAGES.alreadyCancelled],
      [
        "55000",
        "Solo se pueden cancelar reservas cuya fecha de entrada sea posterior a hoy",
        HOST_CANCEL_MESSAGES.alreadyStarted,
      ],
      ["PGRST301", "JWT expired", HOST_CANCEL_MESSAGES.sessionExpired],
      ["XX000", "internal error", HOST_CANCEL_MESSAGES.generic],
    ])("%s %s", async (code, message, expected) => {
      const { result } = run(ok(futureRow), HOST, dbError(code, message));
      expect(await result).toEqual({ status: "error", message: expected });
    });
  });
});

describe("hostCancelledNoticePath", () => {
  it("vuelve al panel del anfitrión con la reserva cancelada", () => {
    expect(hostCancelledNoticePath(BOOKING_ID)).toBe(`/anfitrion?cancelada=${BOOKING_ID}`);
  });

  it("conserva el filtro por casa si es un UUID", () => {
    const houseId = "f6eb4baa-d138-4540-823c-19956308bd60";
    expect(hostCancelledNoticePath(BOOKING_ID, houseId)).toBe(
      `/anfitrion?cancelada=${BOOKING_ID}&casa=${houseId}`,
    );
  });

  it.each(["", "no-es-uuid", "/evil&x=1", undefined, 42])(
    "ignora un filtro que no es un UUID (%s)",
    (houseFilter) => {
      expect(hostCancelledNoticePath(BOOKING_ID, houseFilter)).toBe(
        `/anfitrion?cancelada=${BOOKING_ID}`,
      );
    },
  );
});
