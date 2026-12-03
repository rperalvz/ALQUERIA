import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { INVALID_FORM_MESSAGE } from "@/lib/auth/form-state";
import {
  EDITED_PARAM,
  EDIT_HOUSE_ID_FIELD,
  buildHouseUpdate,
  editHousePath,
  editedNoticePath,
  parseEditedParam,
  updateHouse,
  type EditUser,
  type RawEditForm,
} from "@/lib/houses/edit";
import { EDIT_MESSAGES, PUBLISH_MESSAGES } from "@/lib/houses/publish-errors";
import { publishHouseSchema } from "@/lib/houses/publish-schema";

type Result = Readonly<{ data: unknown; error: { code?: string; message: string } | null }>;

/** Cliente de Supabase falso: responde al UPDATE y registra lo que se envía. */
function fakeClient(result: Result) {
  const calls: unknown[][] = [];
  const updates: Record<string, unknown>[] = [];
  const client = {
    from(table: string) {
      calls.push(["from", table]);
      return {
        update: (payload: Record<string, unknown>) => {
          updates.push(payload);
          return {
            eq: (column: string, value: string) => {
              calls.push(["eq", column, value]);
              return {
                select: (columns: string) => {
                  calls.push(["select", columns]);
                  return Promise.resolve(result);
                },
              };
            },
          };
        },
      };
    },
  };
  return { client: client as unknown as SupabaseClient, calls, updates };
}

const HOUSE_ID = "f6eb4baa-d138-4540-823c-19956308bd60";
const HOST: EditUser = { id: "11111111-1111-1111-1111-111111111111", role: "host" };
const GUEST: EditUser = { id: "33333333-3333-3333-3333-333333333333", role: "guest" };

const form: RawEditForm = {
  [EDIT_HOUSE_ID_FIELD]: HOUSE_ID,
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

const ONE_ROW: Result = { data: [{ id: HOUSE_ID }], error: null };

describe("updateHouse", () => {
  it("actualiza la casa y devuelve su id", async () => {
    const { client, calls } = fakeClient(ONE_ROW);
    const result = await updateHouse({ supabase: client, user: HOST }, form);

    expect(result).toEqual({ status: "success", houseId: HOUSE_ID });
    expect(calls).toContainEqual(["from", "houses"]);
    expect(calls).toContainEqual(["eq", "id", HOUSE_ID]);
    expect(calls).toContainEqual(["select", "id"]);
  });

  it("el UPDATE envía solo los campos editables, validados y convertidos", async () => {
    const { client, updates } = fakeClient(ONE_ROW);
    await updateHouse({ supabase: client, user: HOST }, form);

    expect(updates).toEqual([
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

  it("nunca envía id, host_id ni created_at, aunque el cliente los mande", async () => {
    const { client, updates } = fakeClient(ONE_ROW);
    const hostile = {
      ...form,
      host_id: "22222222-2222-2222-2222-222222222222",
      hostId: "22222222-2222-2222-2222-222222222222",
      id: "00000000-0000-0000-0000-000000000000",
      created_at: "2020-01-01",
    } as RawEditForm;
    await updateHouse({ supabase: client, user: HOST }, hostile);

    const [payload] = updates;
    expect(Object.keys(payload ?? {}).sort()).toEqual(
      [
        "bedrooms",
        "description",
        "has_pool",
        "has_wifi",
        "max_guests",
        "pets_allowed",
        "price_per_night",
        "province",
        "title",
      ].sort(),
    );
    for (const forbidden of ["id", "host_id", "created_at", "houseId", "hostId"]) {
      expect(payload).not.toHaveProperty(forbidden);
    }
  });

  it("sin sesión: pide iniciar sesión y no consulta la base de datos", async () => {
    const { client, calls } = fakeClient(ONE_ROW);
    const result = await updateHouse({ supabase: client, user: null }, form);

    expect(result).toMatchObject({ status: "error", message: EDIT_MESSAGES.signInRequired });
    expect(calls).toEqual([]);
  });

  it("un guest: solo los anfitriones editan (H-01) y no consulta la base de datos", async () => {
    const { client, calls } = fakeClient(ONE_ROW);
    const result = await updateHouse({ supabase: client, user: GUEST }, form);

    expect(result).toMatchObject({ status: "error", message: EDIT_MESSAGES.onlyHosts });
    expect(calls).toEqual([]);
  });

  it.each([undefined, "", "abc", "1234", 42, ["x"]])(
    "id no válido (%j): casa no encontrada sin consultar la base de datos (D-03)",
    async (houseId) => {
      const { client, calls } = fakeClient(ONE_ROW);
      const result = await updateHouse(
        { supabase: client, user: HOST },
        { ...form, [EDIT_HOUSE_ID_FIELD]: houseId },
      );

      expect(result).toMatchObject({ status: "error", message: EDIT_MESSAGES.houseNotFound });
      expect(calls).toEqual([]);
    },
  );

  it("datos no válidos: errores por campo y lo escrito, sin tocar la base de datos (D-03)", async () => {
    const { client, calls } = fakeClient(ONE_ROW);
    const result = await updateHouse(
      { supabase: client, user: HOST },
      { ...form, title: "  ", pricePerNight: "0", province: "Atlantis", maxGuests: "99" },
    );

    expect(result.status).toBe("error");
    if (result.status !== "error") {
      return;
    }
    expect(result.message).toBe(INVALID_FORM_MESSAGE);
    expect(Object.keys(result.fieldErrors).sort()).toEqual(
      ["maxGuests", "pricePerNight", "province", "title"].sort(),
    );
    expect(result.values).toMatchObject({ title: "  ", province: "Atlantis", petsAllowed: true });
    expect(calls).toEqual([]);
  });

  it("casa ajena o inexistente (RLS oculta la fila, 0 filas): aviso sin distinguir los casos", async () => {
    for (const data of [[], null]) {
      const { client } = fakeClient({ data, error: null });
      const result = await updateHouse({ supabase: client, user: HOST }, form);
      expect(result).toMatchObject({ status: "error", message: EDIT_MESSAGES.houseNotFound });
    }
  });

  it("más de una fila actualizada no se da por buena", async () => {
    const { client } = fakeClient({ data: [{ id: HOUSE_ID }, { id: HOUSE_ID }], error: null });
    expect(await updateHouse({ supabase: client, user: HOST }, form)).toMatchObject({
      status: "error",
    });
  });

  it("42501 de la RLS: sin permiso para editar, con lo escrito", async () => {
    const { client } = fakeClient({ data: null, error: { code: "42501", message: "violates row-level security" } });
    const result = await updateHouse({ supabase: client, user: HOST }, form);

    expect(result).toMatchObject({ status: "error", message: EDIT_MESSAGES.forbidden });
    if (result.status === "error") {
      expect(result.values.title).toBe("  Casa del Olivo ");
    }
  });

  it("23514 de un CHECK se atribuye al campo", async () => {
    const { client } = fakeClient({
      data: null,
      error: {
        code: "23514",
        message: 'new row for relation "houses" violates check constraint "houses_price_per_night_positive"',
      },
    });
    const result = await updateHouse({ supabase: client, user: HOST }, form);

    expect(result).toMatchObject({
      status: "error",
      message: INVALID_FORM_MESSAGE,
      fieldErrors: { pricePerNight: PUBLISH_MESSAGES.priceInvalid },
    });
  });

  it("un error desconocido no filtra el mensaje de Postgres", async () => {
    const { client } = fakeClient({ data: null, error: { code: "XX000", message: "internal secret detail" } });
    const result = await updateHouse({ supabase: client, user: HOST }, form);

    expect(result).toMatchObject({ status: "error", message: EDIT_MESSAGES.generic });
    expect(JSON.stringify(result)).not.toContain("secret");
  });

  it("sesión caducada (JWT): mensaje de sesión", async () => {
    const { client } = fakeClient({ data: null, error: { code: "PGRST301", message: "JWT expired" } });
    expect(await updateHouse({ supabase: client, user: HOST }, form)).toMatchObject({
      message: EDIT_MESSAGES.sessionExpired,
    });
  });
});

describe("buildHouseUpdate", () => {
  it("traduce los datos validados a columnas, y solo esas", () => {
    const data = publishHouseSchema.parse({
      title: "Casa",
      description: "",
      province: "Girona",
      pricePerNight: "120",
      maxGuests: "1",
      bedrooms: "1",
    });
    expect(buildHouseUpdate(data)).toEqual({
      title: "Casa",
      description: "",
      province: "Girona",
      price_per_night: 120,
      max_guests: 1,
      bedrooms: 1,
      pets_allowed: false,
      has_pool: false,
      has_wifi: false,
    });
  });
});

describe("rutas y aviso de edición", () => {
  it("construye la página de edición y la URL con el aviso", () => {
    expect(editHousePath(HOUSE_ID)).toBe(`/anfitrion/casas/${HOUSE_ID}/editar`);
    expect(EDITED_PARAM).toBe("editada");
    expect(editedNoticePath(HOUSE_ID)).toBe(`/anfitrion?editada=${HOUSE_ID}`);
  });

  it("parseEditedParam solo acepta un UUID", () => {
    expect(parseEditedParam(HOUSE_ID)).toBe(HOUSE_ID);
    for (const value of [undefined, "", "abc", [HOUSE_ID], "'; drop table houses"]) {
      expect(parseEditedParam(value)).toBeNull();
    }
  });
});
