import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { INVALID_FORM_MESSAGE } from "@/lib/auth/form-state";
import type { BookingUser } from "@/lib/bookings/access";
import {
  REVIEWED_PARAM,
  collectReviewValues,
  createReview,
  parseReviewedParam,
  reviewPagePath,
  reviewedNoticePath,
  type RawReviewForm,
} from "@/lib/reviews/create";
import { REVIEW_MESSAGES } from "@/lib/reviews/errors";
import { REVIEW_FIELD_MESSAGES } from "@/lib/reviews/schema";

type Result = Readonly<{ data: unknown; error: { code?: string; message: string } | null }>;

/**
 * Cliente de Supabase falso: responde a la lectura de la reserva, a la de la
 * valoración previa y al INSERT, y registra todo lo que se le pide. No tiene
 * `update` ni `delete`: las valoraciones no se modifican.
 */
function fakeClient({
  booking = ok(finishedRow),
  existing = ok(null),
  insert = ok(null),
}: Partial<Record<"booking" | "existing" | "insert", Result>> = {}) {
  const calls: unknown[][] = [];
  const inserts: Record<string, unknown>[] = [];
  const client = {
    from(table: string) {
      calls.push(["from", table]);
      const filters = {
        eq(column: string, value: unknown) {
          calls.push(["eq", table, column, value]);
          return filters;
        },
        maybeSingle: () => Promise.resolve(table === "bookings" ? booking : existing),
      };
      return {
        select: (columns: string) => {
          calls.push(["select", table, columns]);
          return filters;
        },
        insert: (payload: Record<string, unknown>) => {
          calls.push(["insert", table]);
          inserts.push(payload);
          return Promise.resolve(insert);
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

const BOOKING_ID = "b0000000-0000-0000-0000-000000000001";
const HOUSE_ID = "a1000000-0000-0000-0000-000000000001";
const GUEST: BookingUser = { id: "33333333-3333-3333-3333-333333333333", role: "guest" };
const HOST: BookingUser = { id: "11111111-1111-1111-1111-111111111111", role: "host" };
// 23:30 UTC del 9 de enero = 10 de enero en Madrid.
const NOW = new Date("2027-01-09T23:30:00Z");

const finishedRow = { id: BOOKING_ID, house_id: HOUSE_ID, status: "confirmed", check_out: "2027-01-05" };
const form: RawReviewForm = { bookingId: BOOKING_ID, rating: "4", comment: "  Muy tranquila \r\n Volveremos " };

function run(client: SupabaseClient, raw: RawReviewForm = form, user: BookingUser | null = GUEST) {
  return createReview({ supabase: client, user, now: NOW }, raw);
}

describe("createReview", () => {
  it("guarda la valoración enviando solo booking_id, rating y comment", async () => {
    const { client, calls, inserts } = fakeClient();
    const result = await run(client);

    expect(result).toEqual({ status: "success", bookingId: BOOKING_ID, houseId: HOUSE_ID });
    expect(inserts).toEqual([
      { booking_id: BOOKING_ID, rating: 4, comment: "Muy tranquila \n Volveremos" },
    ]);
    // Nunca house_id ni guest_id: los fija el trigger desde la reserva.
    expect(Object.keys(inserts[0] ?? {})).toEqual(["booking_id", "rating", "comment"]);
    // V-01: la reserva se busca entre las del usuario.
    expect(calls).toContainEqual(["eq", "bookings", "id", BOOKING_ID]);
    expect(calls).toContainEqual(["eq", "bookings", "guest_id", GUEST.id]);
    // V-02: comprueba si ya hay valoración.
    expect(calls).toContainEqual(["eq", "reviews", "booking_id", BOOKING_ID]);
  });

  it("comentario vacío permitido (V-03: 0 caracteres)", async () => {
    const { client, inserts } = fakeClient();
    const result = await run(client, { bookingId: BOOKING_ID, rating: "1" });
    expect(result.status).toBe("success");
    expect(inserts).toEqual([{ booking_id: BOOKING_ID, rating: 1, comment: "" }]);
  });

  describe("D-03: no toca la base de datos si el id no es válido", () => {
    for (const bookingId of [undefined, "", "abc", 42, `${BOOKING_ID}x`, ` ${BOOKING_ID}`]) {
      it(`id ${JSON.stringify(bookingId)}`, async () => {
        const { client, calls } = fakeClient();
        const result = await run(client, { ...form, bookingId });
        expect(result).toMatchObject({ status: "error", message: REVIEW_MESSAGES.notFound });
        expect(calls).toEqual([]);
      });
    }
  });

  describe("sesión y rol comprobados en el servidor", () => {
    it("sin sesión no consulta ni inserta", async () => {
      const { client, calls } = fakeClient();
      const result = await run(client, form, null);
      expect(result).toMatchObject({ status: "error", message: REVIEW_MESSAGES.signInRequired });
      expect(calls).toEqual([]);
    });

    it("un anfitrión no puede valorar", async () => {
      const { client, calls } = fakeClient();
      const result = await run(client, form, HOST);
      expect(result).toMatchObject({ status: "error", message: REVIEW_MESSAGES.onlyGuests });
      expect(calls).toEqual([]);
    });
  });

  describe("V-03: nota y comentario validados con zod antes de tocar la base de datos", () => {
    for (const rating of ["0", "6", "3.5", "", undefined]) {
      it(`nota ${JSON.stringify(rating)}`, async () => {
        const { client, calls } = fakeClient();
        const result = await run(client, { ...form, rating });
        expect(result).toMatchObject({ status: "error", message: INVALID_FORM_MESSAGE });
        expect(result.status === "error" && result.fieldErrors.rating).toBeTruthy();
        expect(calls).toEqual([]);
      });
    }

    it("comentario de 1001 caracteres", async () => {
      const { client, calls } = fakeClient();
      const result = await run(client, { ...form, comment: "a".repeat(1001) });
      expect(result).toMatchObject({
        status: "error",
        fieldErrors: { comment: REVIEW_FIELD_MESSAGES.commentTooLong },
      });
      expect(calls).toEqual([]);
    });

    it("devuelve lo escrito para no vaciar el formulario", async () => {
      const { client } = fakeClient();
      const result = await run(client, { ...form, rating: "9", comment: "Hola" });
      expect(result).toMatchObject({ values: { rating: "9", comment: "Hola" } });
    });
  });

  describe("V-01 y V-02: comprobación previa con «hoy» en Madrid (sin INSERT)", () => {
    it("reserva ajena o inexistente (no aparece entre las suyas)", async () => {
      const { client, inserts } = fakeClient({ booking: ok(null) });
      expect(await run(client)).toMatchObject({ status: "error", message: REVIEW_MESSAGES.notFound });
      expect(inserts).toEqual([]);
    });

    it("cancelada", async () => {
      const { client, inserts } = fakeClient({ booking: ok({ ...finishedRow, status: "cancelled" }) });
      expect(await run(client)).toMatchObject({ status: "error", message: REVIEW_MESSAGES.cancelled });
      expect(inserts).toEqual([]);
    });

    it("sale mañana (en Madrid) → aún no ha terminado", async () => {
      const { client, inserts } = fakeClient({ booking: ok({ ...finishedRow, check_out: "2027-01-11" }) });
      expect(await run(client)).toMatchObject({ status: "error", message: REVIEW_MESSAGES.notFinished });
      expect(inserts).toEqual([]);
    });

    it("sale hoy en Madrid (aunque en UTC aún sea ayer) → se puede valorar", async () => {
      const { client, inserts } = fakeClient({ booking: ok({ ...finishedRow, check_out: "2027-01-10" }) });
      expect((await run(client)).status).toBe("success");
      expect(inserts).toHaveLength(1);
    });

    it("V-02: ya tiene valoración", async () => {
      const { client, inserts } = fakeClient({ existing: ok({ id: "r1" }) });
      expect(await run(client)).toMatchObject({ status: "error", message: REVIEW_MESSAGES.alreadyReviewed });
      expect(inserts).toEqual([]);
    });

    it("fila de la reserva malformada → error de carga", async () => {
      const { client, inserts } = fakeClient({ booking: ok({ id: BOOKING_ID }) });
      expect(await run(client)).toMatchObject({ status: "error", message: REVIEW_MESSAGES.bookingLoadFailed });
      expect(inserts).toEqual([]);
    });
  });

  describe("D-07: errores de lectura", () => {
    it("fallo al leer la reserva", async () => {
      const { client, inserts } = fakeClient({ booking: dbError("XX000", "boom") });
      expect(await run(client)).toMatchObject({ status: "error", message: REVIEW_MESSAGES.bookingLoadFailed });
      expect(inserts).toEqual([]);
    });

    it("fallo al leer la valoración previa", async () => {
      const { client, inserts } = fakeClient({ existing: dbError("XX000", "boom") });
      expect(await run(client)).toMatchObject({ status: "error", message: REVIEW_MESSAGES.bookingLoadFailed });
      expect(inserts).toEqual([]);
    });

    it("sesión caducada al leer", async () => {
      const { client } = fakeClient({ booking: dbError("PGRST303", "JWT expired") });
      expect(await run(client)).toMatchObject({ status: "error", message: REVIEW_MESSAGES.sessionExpired });
    });
  });

  describe("errores de la base de datos al insertar (la garantía real)", () => {
    it("V-02: 23505 (otra pestaña la valoró antes) → ya valorada", async () => {
      const { client } = fakeClient({
        insert: dbError("23505", 'duplicate key value violates unique constraint "reviews_booking_id_key"'),
      });
      expect(await run(client)).toMatchObject({ status: "error", message: REVIEW_MESSAGES.alreadyReviewed });
    });

    it("V-01: 42501 (RLS) → no permitida", async () => {
      const { client } = fakeClient({
        insert: dbError("42501", 'new row violates row-level security policy for table "reviews"'),
      });
      expect(await run(client)).toMatchObject({ status: "error", message: REVIEW_MESSAGES.forbidden });
    });

    it("V-03: 23514 del comentario → error en el campo", async () => {
      const { client } = fakeClient({
        insert: dbError("23514", 'violates check constraint "reviews_comment_length"'),
      });
      expect(await run(client)).toMatchObject({
        status: "error",
        message: INVALID_FORM_MESSAGE,
        fieldErrors: { comment: REVIEW_FIELD_MESSAGES.commentTooLong },
      });
    });

    it("otro error → genérico", async () => {
      const { client } = fakeClient({ insert: dbError("XX000", "boom") });
      expect(await run(client)).toMatchObject({ status: "error", message: REVIEW_MESSAGES.generic });
    });
  });
});

describe("rutas y parámetros", () => {
  it("reviewPagePath y reviewedNoticePath", () => {
    expect(reviewPagePath(BOOKING_ID)).toBe(`/mis-reservas/${BOOKING_ID}/valorar`);
    expect(reviewedNoticePath(BOOKING_ID)).toBe(`/mis-reservas?${REVIEWED_PARAM}=${BOOKING_ID}`);
  });

  it("parseReviewedParam solo acepta un UUID", () => {
    expect(parseReviewedParam(BOOKING_ID)).toBe(BOOKING_ID);
    expect(parseReviewedParam(undefined)).toBeNull();
    expect(parseReviewedParam("abc")).toBeNull();
    expect(parseReviewedParam([BOOKING_ID, BOOKING_ID])).toBeNull();
  });

  it("collectReviewValues ignora lo que no es texto", () => {
    expect(collectReviewValues({ rating: "3", comment: "Hola" })).toEqual({ rating: "3", comment: "Hola" });
    expect(collectReviewValues({ rating: 3, comment: undefined })).toEqual({ rating: "", comment: "" });
  });
});
