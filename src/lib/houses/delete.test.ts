import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import {
  DELETE_HOUSE_ID_FIELD,
  DELETE_MESSAGES,
  deleteErrorMessage,
  deleteHouse,
  deleteHousePath,
  deletedNoticePath,
  parseDeletedParam,
} from "@/lib/houses/delete";

const HOUSE_ID = "f6eb4baa-d138-4540-823c-19956308bd60";
const HOST_ID = "11111111-1111-1111-1111-111111111111";
const PATHS = [`${HOUSE_ID}/aaaa.webp`, `${HOUSE_ID}/bbbb.webp`];

type DbError = Readonly<{ code?: string; message: string }>;
type Result = Readonly<{ data: unknown; error: DbError | null }>;

type Scenario = Readonly<{
  house: Result;
  bookings: Result;
  photos: Result;
  /** Respuesta de Storage al borrar (por defecto, todos los objetos). */
  storage: (paths: string[]) => Promise<{ data: unknown; error: DbError | null }> | never;
  deleteHouse: Result;
  deletePhotoRows: Result;
}>;

const ok = (data: unknown): Result => ({ data, error: null });

const DEFAULT: Scenario = {
  house: ok({ id: HOUSE_ID, title: "Casa del Olivo" }),
  bookings: ok([]),
  photos: ok(PATHS.map((path) => ({ path }))),
  storage: (paths) => Promise.resolve({ data: paths.map((name) => ({ name })), error: null }),
  deleteHouse: ok([{ id: HOUSE_ID }]),
  deletePhotoRows: ok(null),
};

/** Cliente falso que registra las operaciones, en orden. */
function fakeClient(overrides: Partial<Scenario> = {}) {
  const scenario = { ...DEFAULT, ...overrides };
  const log: string[] = [];
  const filters: Record<string, string> = {};

  function from(table: string) {
    let op = "select";
    const query = {
      select() {
        return query;
      },
      delete() {
        op = "delete";
        return query;
      },
      eq(column: string, value: string) {
        filters[`${table}.${op}.${column}`] = value;
        return query;
      },
      limit() {
        return query;
      },
      maybeSingle() {
        log.push(`${table}.select`);
        return Promise.resolve(scenario.house);
      },
      then(resolve: (value: Result) => unknown, reject: (reason: unknown) => unknown) {
        log.push(`${table}.${op}`);
        const result =
          table === "bookings"
            ? scenario.bookings
            : table === "house_photos"
              ? op === "delete"
                ? scenario.deletePhotoRows
                : scenario.photos
              : scenario.deleteHouse;
        return Promise.resolve(result).then(resolve, reject);
      },
    };
    return query;
  }

  const client = {
    from,
    storage: {
      from(bucket: string) {
        return {
          remove(paths: string[]) {
            log.push(`storage.remove:${bucket}:${paths.length}`);
            return scenario.storage(paths);
          },
        };
      },
    },
  };
  return { client: client as unknown as SupabaseClient, log, filters };
}

const host = { id: HOST_ID, role: "host" } as const;
const run = (client: SupabaseClient, raw: unknown = { [DELETE_HOUSE_ID_FIELD]: HOUSE_ID }) =>
  deleteHouse({ supabase: client, user: host }, raw as Record<string, unknown>);

describe("deleteHouse", () => {
  it("casa propia sin reservas: borra los objetos y después la casa, en ese orden", async () => {
    const { client, log, filters } = fakeClient();
    await expect(run(client)).resolves.toEqual({ status: "success", houseId: HOUSE_ID, orphan: false });
    expect(log).toEqual([
      "houses.select",
      "bookings.select",
      "house_photos.select",
      "storage.remove:house-photos:2",
      "houses.delete",
    ]);
    // El DELETE va filtrado por id y por anfitrión (nunca una casa ajena).
    expect(filters["houses.delete.id"]).toBe(HOUSE_ID);
    expect(filters["houses.delete.host_id"]).toBe(HOST_ID);
  });

  it("sin fotos: no llama a Storage", async () => {
    const { client, log } = fakeClient({ photos: ok([]) });
    await expect(run(client)).resolves.toMatchObject({ status: "success", orphan: false });
    expect(log.some((entry) => entry.startsWith("storage"))).toBe(false);
    expect(log.at(-1)).toBe("houses.delete");
  });

  it("rutas repetidas: se borran una sola vez", async () => {
    const { client, log } = fakeClient({ photos: ok([{ path: PATHS[0] }, { path: PATHS[0] }]) });
    await expect(run(client)).resolves.toMatchObject({ status: "success", orphan: false });
    expect(log).toContain("storage.remove:house-photos:1");
  });

  it("con reservas (también canceladas): no borra nada y lo explica", async () => {
    const { client, log } = fakeClient({ bookings: ok([{ id: "b1" }]) });
    await expect(run(client)).resolves.toEqual({
      status: "error",
      message: DELETE_MESSAGES.hasBookings,
    });
    expect(log).toEqual(["houses.select", "bookings.select"]);
  });

  it("casa ajena o inexistente: «no encontrada», sin tocar nada", async () => {
    const { client, log } = fakeClient({ house: ok(null) });
    await expect(run(client)).resolves.toEqual({
      status: "error",
      message: DELETE_MESSAGES.houseNotFound,
    });
    expect(log).toEqual(["houses.select"]);
  });

  it.each([[undefined], [null], [""], ["no-es-uuid"], [42], ["' or 1=1 --"]])(
    "id inválido %j: «no encontrada», sin consultar nada",
    async (id) => {
      const { client, log } = fakeClient();
      await expect(run(client, { [DELETE_HOUSE_ID_FIELD]: id })).resolves.toEqual({
        status: "error",
        message: DELETE_MESSAGES.houseNotFound,
      });
      expect(log).toEqual([]);
    },
  );

  it("sin sesión o sin rol host: mensaje claro, sin consultar nada", async () => {
    const { client, log } = fakeClient();
    const raw = { [DELETE_HOUSE_ID_FIELD]: HOUSE_ID };
    await expect(deleteHouse({ supabase: client, user: null }, raw)).resolves.toEqual({
      status: "error",
      message: DELETE_MESSAGES.signInRequired,
    });
    await expect(
      deleteHouse({ supabase: client, user: { id: HOST_ID, role: "guest" } }, raw),
    ).resolves.toEqual({ status: "error", message: DELETE_MESSAGES.onlyHosts });
    expect(log).toEqual([]);
  });

  it("carrera: aparece una reserva antes del DELETE (23503): mensaje de reservas y fotos repuestas como «sin fotos»", async () => {
    const { client, log } = fakeClient({
      deleteHouse: { data: null, error: { code: "23503", message: "violates foreign key constraint" } },
    });
    const result = await run(client);
    expect(result).toEqual({
      status: "error",
      message: `${DELETE_MESSAGES.hasBookings}${DELETE_MESSAGES.photosLost}`,
    });
    // Los archivos ya estaban borrados: se quitan las filas para no dejar fotos rotas.
    expect(log).toEqual([
      "houses.select",
      "bookings.select",
      "house_photos.select",
      "storage.remove:house-photos:2",
      "houses.delete",
      "house_photos.delete",
    ]);
  });

  it("carrera sin fotos: solo el mensaje de reservas y no toca house_photos", async () => {
    const { client, log } = fakeClient({
      photos: ok([]),
      deleteHouse: { data: null, error: { code: "23503", message: "fk" } },
    });
    await expect(run(client)).resolves.toEqual({
      status: "error",
      message: DELETE_MESSAGES.hasBookings,
    });
    expect(log.filter((entry) => entry.startsWith("house_photos.delete"))).toEqual([]);
  });

  it("carrera con borrado parcial de objetos: avisa sin borrar filas", async () => {
    const { client, log } = fakeClient({
      storage: () => Promise.resolve({ data: [{ name: PATHS[0] }], error: null }),
      deleteHouse: { data: null, error: { code: "23503", message: "fk" } },
    });
    await expect(run(client)).resolves.toEqual({
      status: "error",
      message: `${DELETE_MESSAGES.hasBookings}${DELETE_MESSAGES.photosMaybeLost}`,
    });
    expect(log).not.toContain("house_photos.delete");
  });

  it("falla Storage (error): no borra la casa y avisa", async () => {
    for (const storage of [
      () => Promise.resolve({ data: null, error: { message: "Failed to fetch" } }),
      () => {
        throw new Error("red caída");
      },
    ]) {
      const { client, log } = fakeClient({ storage });
      await expect(run(client)).resolves.toEqual({
        status: "error",
        message: DELETE_MESSAGES.storageFailed,
      });
      expect(log).not.toContain("houses.delete");
    }
  });

  it("Storage borra menos objetos de los esperados (RLS u objeto ausente): elimina y avisa del huérfano", async () => {
    const { client } = fakeClient({
      storage: () => Promise.resolve({ data: [{ name: PATHS[0] }], error: null }),
    });
    await expect(run(client)).resolves.toEqual({ status: "success", houseId: HOUSE_ID, orphan: true });
  });

  it("DELETE sin filas (otra petición ya la eliminó): «no encontrada»", async () => {
    const { client } = fakeClient({ deleteHouse: ok([]) });
    await expect(run(client)).resolves.toEqual({
      status: "error",
      message: DELETE_MESSAGES.houseNotFound,
    });
  });

  it("errores de lectura (casa, reservas o fotos): mensaje genérico y no se borra nada", async () => {
    const failed: Result = { data: null, error: { message: "boom" } };
    for (const overrides of [{ house: failed }, { bookings: failed }, { photos: failed }]) {
      const { client, log } = fakeClient(overrides);
      await expect(run(client)).resolves.toEqual({ status: "error", message: DELETE_MESSAGES.generic });
      expect(log.some((entry) => entry.startsWith("storage") || entry === "houses.delete")).toBe(false);
    }
  });

  it("error genérico del DELETE: mensaje genérico", async () => {
    const { client } = fakeClient({
      photos: ok([]),
      deleteHouse: { data: null, error: { code: "XX000", message: "boom" } },
    });
    await expect(run(client)).resolves.toEqual({ status: "error", message: DELETE_MESSAGES.generic });
  });
});

describe("deleteErrorMessage", () => {
  it.each([
    ["23503", DELETE_MESSAGES.hasBookings],
    ["42501", DELETE_MESSAGES.forbidden],
    ["PGRST301", DELETE_MESSAGES.sessionExpired],
    ["PGRST303", DELETE_MESSAGES.sessionExpired],
    ["XX000", DELETE_MESSAGES.generic],
  ])("%s", (code, message) => {
    expect(deleteErrorMessage({ code, message: "x" })).toBe(message);
  });
  it("sin código: genérico", () => {
    expect(deleteErrorMessage({ message: "x" })).toBe(DELETE_MESSAGES.generic);
  });
});

describe("rutas y aviso", () => {
  it("la confirmación está en /anfitrion/casas/<id>/eliminar", () => {
    expect(deleteHousePath(HOUSE_ID)).toBe(`/anfitrion/casas/${HOUSE_ID}/eliminar`);
  });

  it("el redirect lleva un flag, nunca texto libre", () => {
    expect(deletedNoticePath(false)).toBe("/anfitrion?eliminada=ok");
    expect(deletedNoticePath(true)).toBe("/anfitrion?eliminada=huerfana");
  });

  it("solo se aceptan los flags válidos de la URL", () => {
    expect(parseDeletedParam("ok")).toBe("ok");
    expect(parseDeletedParam("huerfana")).toBe("huerfana");
    for (const value of [undefined, "", "1", "<b>x</b>", ["ok"], "OK"]) {
      expect(parseDeletedParam(value)).toBeNull();
    }
  });
});
