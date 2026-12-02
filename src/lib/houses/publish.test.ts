import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { INVALID_FORM_MESSAGE } from "@/lib/auth/form-state";
import { PUBLISH_MESSAGES } from "@/lib/houses/publish-errors";
import {
  NEW_HOUSE_PATH,
  collectValues,
  parsePublishedParam,
  publishHouse,
  publishedNoticePath,
  type PublishUser,
  type RawPublishForm,
} from "@/lib/houses/publish";

type Result = Readonly<{ data: unknown; error: { code?: string; message: string } | null }>;

/** Cliente de Supabase falso: responde al INSERT de la casa y registra lo que se envía. */
function fakeClient(insert: Result) {
  const calls: unknown[][] = [];
  const inserts: Record<string, unknown>[] = [];
  const client = {
    from(table: string) {
      calls.push(["from", table]);
      return {
        insert: (payload: Record<string, unknown>) => {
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
const HOST: PublishUser = { id: "11111111-1111-1111-1111-111111111111", role: "host" };
const GUEST: PublishUser = { id: "33333333-3333-3333-3333-333333333333", role: "guest" };

const form: RawPublishForm = {
  title: "  Casa del Olivo ",
  description: "Tranquila",
  province: "Teruel",
  pricePerNight: "85,50",
  maxGuests: "4",
  bedrooms: "2",
  petsAllowed: "on",
  hasPool: undefined,
  hasWifi: "on",
};

describe("publishHouse", () => {
  it("publica la casa y devuelve su id", async () => {
    const { client, calls } = fakeClient(ok({ id: HOUSE_ID }));
    const result = await publishHouse({ supabase: client, user: HOST }, form);

    expect(result).toEqual({ status: "success", houseId: HOUSE_ID });
    expect(calls).toContainEqual(["from", "houses"]);
    expect(calls).toContainEqual(["select", "id"]);
  });

  it("inserta los datos validados y convertidos", async () => {
    const { client, inserts } = fakeClient(ok({ id: HOUSE_ID }));
    await publishHouse({ supabase: client, user: HOST }, form);

    expect(inserts).toEqual([
      {
        title: "Casa del Olivo",
        description: "Tranquila",
        province: "Teruel",
        price_per_night: 85.5,
        max_guests: 4,
        bedrooms: 2,
        pets_allowed: true,
        has_pool: false,
        has_wifi: true,
      },
    ]);
  });

  it("H-01: no envía host_id (ni id) aunque el formulario los traiga", async () => {
    const { client, inserts } = fakeClient(ok({ id: HOUSE_ID }));
    const tampered = { ...form, host_id: GUEST.id, hostId: GUEST.id, id: "x" } as RawPublishForm;
    await publishHouse({ supabase: client, user: HOST }, tampered);

    expect(inserts).toHaveLength(1);
    const payload = inserts[0] ?? {};
    expect(payload).not.toHaveProperty("host_id");
    expect(payload).not.toHaveProperty("hostId");
    expect(payload).not.toHaveProperty("id");
  });

  it("H-01: sin sesión no inserta y pide iniciar sesión", async () => {
    const { client, inserts } = fakeClient(ok({ id: HOUSE_ID }));
    const result = await publishHouse({ supabase: client, user: null }, form);

    expect(inserts).toHaveLength(0);
    expect(result).toMatchObject({ status: "error", message: PUBLISH_MESSAGES.signInRequired });
  });

  it("H-01: un inquilino no inserta", async () => {
    const { client, inserts } = fakeClient(ok({ id: HOUSE_ID }));
    const result = await publishHouse({ supabase: client, user: GUEST }, form);

    expect(inserts).toHaveLength(0);
    expect(result).toMatchObject({ status: "error", message: PUBLISH_MESSAGES.onlyHosts });
  });

  it("H-02: si la validación falla no inserta y da el error en su campo", async () => {
    const { client, inserts, calls } = fakeClient(ok({ id: HOUSE_ID }));
    const result = await publishHouse(
      { supabase: client, user: HOST },
      { ...form, pricePerNight: "0", maxGuests: "0", bedrooms: "1.5", province: "Narnia", title: " " },
    );

    expect(inserts).toHaveLength(0);
    expect(calls).toHaveLength(0);
    expect(result.status).toBe("error");
    if (result.status === "error") {
      expect(result.message).toBe(INVALID_FORM_MESSAGE);
      expect(Object.keys(result.fieldErrors).sort()).toEqual(
        ["bedrooms", "maxGuests", "pricePerNight", "province", "title"].sort(),
      );
    }
  });

  it("devuelve lo escrito para no vaciar el formulario", async () => {
    const { client } = fakeClient(ok({ id: HOUSE_ID }));
    const result = await publishHouse({ supabase: client, user: HOST }, { ...form, pricePerNight: "abc" });

    expect(result).toMatchObject({
      status: "error",
      values: {
        title: "  Casa del Olivo ",
        province: "Teruel",
        pricePerNight: "abc",
        maxGuests: "4",
        petsAllowed: true,
        hasPool: false,
        hasWifi: true,
      },
    });
  });

  it("42501 de la base de datos: sin permiso", async () => {
    const { client } = fakeClient(dbError("42501", "new row violates row-level security policy"));
    const result = await publishHouse({ supabase: client, user: HOST }, form);
    expect(result).toMatchObject({ status: "error", message: PUBLISH_MESSAGES.forbidden, fieldErrors: {} });
  });

  it("23514 de la base de datos: error en el campo afectado", async () => {
    const { client } = fakeClient(
      dbError("23514", 'violates check constraint "houses_price_per_night_positive"'),
    );
    const result = await publishHouse({ supabase: client, user: HOST }, form);
    expect(result).toMatchObject({
      status: "error",
      message: INVALID_FORM_MESSAGE,
      fieldErrors: { pricePerNight: PUBLISH_MESSAGES.priceInvalid },
    });
  });

  it("PGRST301: sesión caducada", async () => {
    const { client } = fakeClient(dbError("PGRST301", "JWT expired"));
    const result = await publishHouse({ supabase: client, user: HOST }, form);
    expect(result).toMatchObject({ status: "error", message: PUBLISH_MESSAGES.sessionExpired });
  });

  it("error desconocido: mensaje genérico", async () => {
    const { client } = fakeClient(dbError("XX000", "boom"));
    const result = await publishHouse({ supabase: client, user: HOST }, form);
    expect(result).toMatchObject({ status: "error", message: PUBLISH_MESSAGES.generic });
  });

  it("sin id en la respuesta: avisa de que la casa se creó, sin invitar a repetirla", async () => {
    const { client } = fakeClient(ok({ id: "no-es-un-uuid" }));
    const result = await publishHouse({ supabase: client, user: HOST }, form);
    expect(result).toMatchObject({ status: "error", message: PUBLISH_MESSAGES.createdWithoutId });
  });
});

describe("collectValues", () => {
  it("usa texto vacío para lo que falte o no sea texto, y falso para las casillas sin marcar", () => {
    expect(collectValues({ title: 5, province: undefined, petsAllowed: "on", hasPool: "no" })).toEqual({
      title: "",
      description: "",
      province: "",
      pricePerNight: "",
      maxGuests: "",
      bedrooms: "",
      petsAllowed: true,
      hasPool: false,
      hasWifi: false,
    });
  });
});

describe("aviso de casa publicada", () => {
  it("la URL lleva el id codificado y la ruta del formulario cuelga del panel", () => {
    expect(publishedNoticePath(HOUSE_ID)).toBe(`/anfitrion?publicada=${HOUSE_ID}`);
    expect(NEW_HOUSE_PATH).toBe("/anfitrion/casas/nueva");
  });

  it("solo acepta un UUID", () => {
    expect(parsePublishedParam(HOUSE_ID)).toBe(HOUSE_ID);
    expect(parsePublishedParam("abc")).toBeNull();
    expect(parsePublishedParam(undefined)).toBeNull();
    expect(parsePublishedParam([HOUSE_ID, HOUSE_ID])).toBeNull();
  });
});
