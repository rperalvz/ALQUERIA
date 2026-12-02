import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { PHOTO_MESSAGES } from "@/lib/houses/photo-errors";
import {
  MAX_POSITION_ATTEMPTS,
  deletePhoto,
  registerPhoto,
  type PhotoUser,
} from "@/lib/houses/photo-manage";

// Cliente de Supabase en memoria (solo para este test): imita las consultas de
// photo-manage.ts (houses, house_photos y Storage) y registra lo que se le pide.
// La RLS se simula con `houses` (id -> host_id): una casa solo es "propia" para su host.
type Row = Record<string, unknown>;
type DbError = Readonly<{ code?: string; message: string }>;

export type FakeOptions = Readonly<{
  /** Casas existentes: id → host_id. */
  houses?: Record<string, string>;
  /** Filas de house_photos. */
  photos?: Row[];
  /** Objetos existentes en el bucket. */
  objects?: string[];
  /** Errores del INSERT en house_photos, uno por intento (`null` = va bien). */
  insertErrors?: (DbError | null)[];
  /** Error al leer la casa, las fotos o al borrar la fila. */
  houseError?: DbError;
  photosReadError?: DbError;
  /** Error al comprobar si una ruta ya está registrada. */
  pathCheckError?: DbError;
  photoDeleteError?: DbError;
  /** El borrado del objeto falla (error) o no borra nada (RLS / no existe). */
  removeError?: DbError;
  removeNothing?: boolean;
  /** Lanza una excepción (fallo de red) al borrar el objeto. */
  removeThrows?: boolean;
}>;

export type FakeClient = Readonly<{
  client: SupabaseClient;
  calls: unknown[][];
  photos: Row[];
  objects: Set<string>;
}>;

class Query implements PromiseLike<{ data: unknown; error: DbError | null }> {
  private filters: [string, unknown][] = [];
  private operation: "select" | "insert" | "delete" = "select";
  private payload: Row | null = null;
  private returning = false;

  constructor(
    private readonly table: string,
    private readonly run: (query: Query) => { data: unknown; error: DbError | null },
  ) {}

  get tableName() {
    return this.table;
  }
  get op() {
    return this.operation;
  }
  get row() {
    return this.payload;
  }
  get where() {
    return this.filters;
  }

  select() {
    this.returning = true;
    return this;
  }
  insert(payload: Row) {
    this.operation = "insert";
    this.payload = payload;
    return this;
  }
  delete() {
    this.operation = "delete";
    return this;
  }
  eq(column: string, value: unknown) {
    this.filters.push([column, value]);
    return this;
  }
  maybeSingle() {
    const result = this.run(this);
    const rows = Array.isArray(result.data) ? result.data : [];
    return Promise.resolve({
      data: result.error ? null : (rows[0] ?? null),
      error: result.error,
    });
  }
  then<T1, T2>(
    onfulfilled?: ((value: { data: unknown; error: DbError | null }) => T1 | PromiseLike<T1>) | null,
    onrejected?: ((reason: unknown) => T2 | PromiseLike<T2>) | null,
  ): PromiseLike<T1 | T2> {
    return Promise.resolve(this.run(this)).then(onfulfilled, onrejected);
  }
  get wantsRows() {
    return this.returning;
  }
}

export function fakePhotoClient(options: FakeOptions = {}): FakeClient {
  const calls: unknown[][] = [];
  const photos: Row[] = (options.photos ?? []).map((row) => ({ ...row }));
  const objects = new Set(options.objects ?? []);
  const insertErrors = [...(options.insertErrors ?? [])];
  const houses = options.houses ?? {};

  const matches = (row: Row, filters: [string, unknown][]) =>
    filters.every(([column, value]) => row[column] === value);

  const run = (query: Query) => {
    const filter = (column: string) => query.where.find(([name]) => name === column)?.[1];
    if (query.tableName === "houses") {
      calls.push(["houses", query.where]);
      if (options.houseError) {
        return { data: null, error: options.houseError };
      }
      const id = filter("id");
      const hostId = filter("host_id");
      const found =
        typeof id === "string" && id in houses && (hostId === undefined || houses[id] === hostId);
      return { data: found ? [{ id, title: "Casa" }] : [], error: null };
    }

    if (query.op === "insert") {
      calls.push(["insert", query.row]);
      const error = insertErrors.shift() ?? null;
      if (error === null && query.row !== null) {
        photos.push({ id: `photo-${photos.length + 1}`, ...query.row });
      }
      return { data: null, error };
    }
    if (query.op === "delete") {
      calls.push(["delete", query.where]);
      if (options.photoDeleteError) {
        return { data: null, error: options.photoDeleteError };
      }
      const removed = photos.filter((row) => matches(row, query.where));
      for (const row of removed) {
        photos.splice(photos.indexOf(row), 1);
      }
      return { data: removed.map((row) => ({ id: row.id })), error: null };
    }
    calls.push(["select", query.where]);
    if (options.photosReadError && filter("path") === undefined) {
      return { data: null, error: options.photosReadError };
    }
    if (options.pathCheckError && filter("path") !== undefined) {
      return { data: null, error: options.pathCheckError };
    }
    return { data: photos.filter((row) => matches(row, query.where)), error: null };
  };

  const client = {
    from: (table: string) => new Query(table, run),
    storage: {
      from: (bucket: string) => ({
        remove: (paths: string[]) => {
          calls.push(["remove", bucket, paths]);
          if (options.removeThrows) {
            return Promise.reject(new TypeError("Failed to fetch"));
          }
          if (options.removeError) {
            return Promise.resolve({ data: null, error: options.removeError });
          }
          const removed = options.removeNothing ? [] : paths.filter((path) => objects.delete(path));
          return Promise.resolve({ data: removed.map((name) => ({ name })), error: null });
        },
      }),
    },
  };
  return { client: client as unknown as SupabaseClient, calls, photos, objects };
}


const HOST: PhotoUser = { id: "11111111-1111-1111-1111-111111111111", role: "host" };
const OTHER_HOST = "22222222-2222-2222-2222-222222222222";
const GUEST: PhotoUser = { id: "33333333-3333-3333-3333-333333333333", role: "guest" };
const HOUSE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OTHER_HOUSE = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const FILE = "00000000-0000-4000-8000-000000000001";
const PATH = `${HOUSE}/${FILE}.webp`;
const PHOTO_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const ownHouses = { [HOUSE]: HOST.id, [OTHER_HOUSE]: OTHER_HOST };

function photoRows(count: number) {
  return Array.from({ length: count }, (_, position) => ({
    id: `p${position}`,
    house_id: HOUSE,
    path: `${HOUSE}/${position}.webp`,
    position,
  }));
}

describe("registerPhoto", () => {
  it("registra la foto con la primera posición libre y no toca el objeto", async () => {
    const fake = fakePhotoClient({ houses: ownHouses, objects: [PATH] });
    const result = await registerPhoto({ supabase: fake.client, user: HOST }, { houseId: HOUSE, path: PATH });

    expect(result).toEqual({ status: "ok", houseId: HOUSE });
    expect(fake.photos).toEqual([expect.objectContaining({ house_id: HOUSE, path: PATH, position: 0 })]);
    expect(fake.objects.has(PATH)).toBe(true);
  });

  it("usa una posición más que la mayor y la portada sigue siendo la menor", async () => {
    const photos = [...photoRows(2)].map((row, index) => ({ ...row, position: index === 0 ? 0 : 4 }));
    const fake = fakePhotoClient({ houses: ownHouses, photos, objects: [PATH] });
    await registerPhoto({ supabase: fake.client, user: HOST }, { houseId: HOUSE, path: PATH });

    expect(fake.photos.at(-1)).toMatchObject({ path: PATH, position: 5 });
  });

  it("admite la décima foto y rechaza la undécima borrando el objeto subido", async () => {
    const nine = fakePhotoClient({ houses: ownHouses, photos: photoRows(9), objects: [PATH] });
    expect(
      await registerPhoto({ supabase: nine.client, user: HOST }, { houseId: HOUSE, path: PATH }),
    ).toEqual({ status: "ok", houseId: HOUSE });
    expect(nine.photos).toHaveLength(10);

    const ten = fakePhotoClient({ houses: ownHouses, photos: photoRows(10), objects: [PATH] });
    const result = await registerPhoto({ supabase: ten.client, user: HOST }, { houseId: HOUSE, path: PATH });
    expect(result).toEqual({ status: "error", message: PHOTO_MESSAGES.limitReached });
    expect(ten.photos).toHaveLength(10);
    expect(ten.objects.has(PATH)).toBe(false);
  });

  it("reintenta con la siguiente posición si otra subida ocupa la misma (UNIQUE)", async () => {
    const clash = { code: "23505", message: "duplicate key value violates unique constraint" };
    const fake = fakePhotoClient({ houses: ownHouses, objects: [PATH], insertErrors: [clash, clash, null] });
    const result = await registerPhoto({ supabase: fake.client, user: HOST }, { houseId: HOUSE, path: PATH });

    expect(result).toEqual({ status: "ok", houseId: HOUSE });
    expect(fake.calls.filter(([name]) => name === "insert")).toHaveLength(3);
  });

  it("si el UNIQUE sigue chocando tras los reintentos, falla con un mensaje claro y borra el objeto", async () => {
    const clash = { code: "23505", message: "duplicate key value violates unique constraint" };
    const fake = fakePhotoClient({
      houses: ownHouses,
      objects: [PATH],
      insertErrors: Array.from({ length: MAX_POSITION_ATTEMPTS }, () => clash),
    });
    const result = await registerPhoto({ supabase: fake.client, user: HOST }, { houseId: HOUSE, path: PATH });

    expect(result).toEqual({ status: "error", message: PHOTO_MESSAGES.conflict });
    expect(fake.objects.has(PATH)).toBe(false);
    expect(fake.photos).toHaveLength(0);
  });

  it("si el INSERT falla (RLS), traduce el error y borra el objeto subido", async () => {
    const fake = fakePhotoClient({
      houses: ownHouses,
      objects: [PATH],
      insertErrors: [{ code: "42501", message: "new row violates row-level security policy" }],
    });
    const result = await registerPhoto({ supabase: fake.client, user: HOST }, { houseId: HOUSE, path: PATH });

    expect(result).toEqual({ status: "error", message: PHOTO_MESSAGES.forbidden });
    expect(fake.objects.has(PATH)).toBe(false);
    expect(fake.calls).toContainEqual(["remove", "house-photos", [PATH]]);
  });

  it("si además no se puede borrar el objeto, lo avisa", async () => {
    const fake = fakePhotoClient({
      houses: ownHouses,
      objects: [PATH],
      insertErrors: [{ message: "boom" }],
      removeError: { message: "no" },
    });
    const result = await registerPhoto({ supabase: fake.client, user: HOST }, { houseId: HOUSE, path: PATH });

    expect(result).toEqual({
      status: "error",
      message: `${PHOTO_MESSAGES.generic}${PHOTO_MESSAGES.orphanLeft}`,
    });
  });

  it("un fallo de red al borrar el objeto tampoco rompe la respuesta", async () => {
    const fake = fakePhotoClient({
      houses: ownHouses,
      objects: [PATH],
      insertErrors: [{ message: "boom" }],
      removeThrows: true,
    });
    const result = await registerPhoto({ supabase: fake.client, user: HOST }, { houseId: HOUSE, path: PATH });
    expect(result.status).toBe("error");
    expect(result.status === "error" && result.message).toContain(PHOTO_MESSAGES.orphanLeft);
  });

  it("una ruta ya registrada nunca pierde su objeto: con la casa llena o con un INSERT fallido", async () => {
    const registered = [...photoRows(9), { id: "dup", house_id: HOUSE, path: PATH, position: 9 }];
    const full = fakePhotoClient({ houses: ownHouses, photos: registered, objects: [PATH] });
    expect(await registerPhoto({ supabase: full.client, user: HOST }, { houseId: HOUSE, path: PATH })).toEqual({
      status: "error",
      message: PHOTO_MESSAGES.limitReached,
    });
    expect(full.objects.has(PATH)).toBe(true);
    expect(full.calls.some(([name]) => name === "remove")).toBe(false);

    const rls = fakePhotoClient({
      houses: ownHouses,
      photos: [{ id: "dup", house_id: HOUSE, path: PATH, position: 0 }],
      objects: [PATH],
      insertErrors: [{ code: "42501", message: "rls" }],
    });
    expect(await registerPhoto({ supabase: rls.client, user: HOST }, { houseId: HOUSE, path: PATH })).toEqual({
      status: "error",
      message: PHOTO_MESSAGES.forbidden,
    });
    expect(rls.objects.has(PATH)).toBe(true);
  });

  it("si no se puede comprobar si la ruta está en uso, no borra el objeto y lo avisa", async () => {
    const fake = fakePhotoClient({
      houses: ownHouses,
      photos: photoRows(10),
      objects: [PATH],
      pathCheckError: { message: "x" },
    });
    const result = await registerPhoto({ supabase: fake.client, user: HOST }, { houseId: HOUSE, path: PATH });

    expect(result).toEqual({
      status: "error",
      message: `${PHOTO_MESSAGES.limitReached}${PHOTO_MESSAGES.orphanLeft}`,
    });
    expect(fake.objects.has(PATH)).toBe(true);
  });

  it("con el perfil ilegible rechaza pero borra el objeto subido", async () => {
    const fake = fakePhotoClient({ houses: ownHouses, objects: [PATH] });
    const result = await registerPhoto(
      { supabase: fake.client, user: null, profileUnavailable: true },
      { houseId: HOUSE, path: PATH },
    );

    expect(result).toEqual({ status: "error", message: PHOTO_MESSAGES.profileUnavailable });
    expect(fake.objects.has(PATH)).toBe(false);
  });

  it("H-01: una casa ajena se rechaza y no se registra nada", async () => {
    const fake = fakePhotoClient({ houses: ownHouses, objects: [`${OTHER_HOUSE}/${FILE}.webp`] });
    const result = await registerPhoto(
      { supabase: fake.client, user: HOST },
      { houseId: OTHER_HOUSE, path: `${OTHER_HOUSE}/${FILE}.webp` },
    );

    expect(result).toEqual({ status: "error", message: PHOTO_MESSAGES.houseNotFound });
    expect(fake.photos).toHaveLength(0);
  });

  it("una casa inexistente se rechaza", async () => {
    const fake = fakePhotoClient({ houses: {}, objects: [PATH] });
    const result = await registerPhoto({ supabase: fake.client, user: HOST }, { houseId: HOUSE, path: PATH });
    expect(result).toEqual({ status: "error", message: PHOTO_MESSAGES.houseNotFound });
  });

  it("sin sesión o con rol guest se rechaza antes de consultar casas", async () => {
    for (const [user, message] of [
      [null, PHOTO_MESSAGES.signInRequired],
      [GUEST, PHOTO_MESSAGES.onlyHosts],
    ] as const) {
      const fake = fakePhotoClient({ houses: ownHouses, objects: [PATH] });
      const result = await registerPhoto({ supabase: fake.client, user }, { houseId: HOUSE, path: PATH });
      expect(result).toEqual({ status: "error", message });
      expect(fake.calls.some(([name]) => name === "houses")).toBe(false);
      expect(fake.photos).toHaveLength(0);
    }
  });

  it("D-03: valida la entrada con zod antes de tocar nada", async () => {
    const invalid: unknown[] = [
      null,
      "texto",
      {},
      { houseId: "no-uuid", path: PATH },
      { houseId: HOUSE, path: `${OTHER_HOUSE}/${FILE}.webp` }, // carpeta de otra casa
      { houseId: HOUSE, path: `${HOUSE}/sub/${FILE}.webp` }, // subcarpeta
      { houseId: HOUSE, path: `${HOUSE}/${FILE}.png` },
      { houseId: HOUSE, path: `${HOUSE}/foto.webp` },
      { houseId: HOUSE, path: `../${HOUSE}/${FILE}.webp` },
      { houseId: HOUSE, path: 42 },
    ];
    for (const input of invalid) {
      const fake = fakePhotoClient({ houses: ownHouses, objects: [PATH] });
      const result = await registerPhoto({ supabase: fake.client, user: HOST }, input);
      expect(result, JSON.stringify(input)).toEqual({ status: "error", message: PHOTO_MESSAGES.invalidRequest });
      expect(fake.calls).toEqual([]);
    }
  });

  it("un fallo al leer la casa o las fotos es un error controlado y borra el objeto", async () => {
    const houseFails = fakePhotoClient({ houses: ownHouses, objects: [PATH], houseError: { message: "x" } });
    expect(
      await registerPhoto({ supabase: houseFails.client, user: HOST }, { houseId: HOUSE, path: PATH }),
    ).toEqual({ status: "error", message: PHOTO_MESSAGES.generic });
    expect(houseFails.objects.has(PATH)).toBe(false);

    const photosFail = fakePhotoClient({ houses: ownHouses, objects: [PATH], photosReadError: { message: "x" } });
    const result = await registerPhoto({ supabase: photosFail.client, user: HOST }, { houseId: HOUSE, path: PATH });
    expect(result.status).toBe("error");
    expect(photosFail.objects.has(PATH)).toBe(false);
  });
});

describe("deletePhoto", () => {
  const photos = [{ id: PHOTO_ID, house_id: HOUSE, path: PATH, position: 0 }];
  const input = { houseId: HOUSE, photoId: PHOTO_ID };

  it("borra la fila y después el objeto, con la ruta guardada en la base de datos", async () => {
    const fake = fakePhotoClient({ houses: ownHouses, photos, objects: [PATH] });
    const result = await deletePhoto({ supabase: fake.client, user: HOST }, input);

    expect(result).toEqual({ status: "ok", houseId: HOUSE, orphan: false });
    expect(fake.photos).toHaveLength(0);
    expect(fake.objects.has(PATH)).toBe(false);
    const order = fake.calls.map(([name]) => name);
    expect(order.indexOf("delete")).toBeLessThan(order.indexOf("remove"));
  });

  it("si el objeto no se puede borrar, la fila ya no existe y se avisa del archivo huérfano", async () => {
    for (const options of [{ removeError: { message: "x" } }, { removeNothing: true }, { removeThrows: true }]) {
      const fake = fakePhotoClient({ houses: ownHouses, photos, objects: [PATH], ...options });
      const result = await deletePhoto({ supabase: fake.client, user: HOST }, input);

      expect(result).toEqual({ status: "ok", houseId: HOUSE, orphan: true });
      expect(fake.photos).toHaveLength(0);
    }
  });

  it("si falla el borrado de la fila no se toca el objeto (nunca una fila rota)", async () => {
    const fake = fakePhotoClient({
      houses: ownHouses,
      photos,
      objects: [PATH],
      photoDeleteError: { code: "42501", message: "rls" },
    });
    const result = await deletePhoto({ supabase: fake.client, user: HOST }, input);

    expect(result).toEqual({ status: "error", message: PHOTO_MESSAGES.forbidden });
    expect(fake.photos).toHaveLength(1);
    expect(fake.objects.has(PATH)).toBe(true);
    expect(fake.calls.some(([name]) => name === "remove")).toBe(false);
  });

  it("H-01: una foto de una casa ajena no se borra", async () => {
    const foreign = [{ id: PHOTO_ID, house_id: OTHER_HOUSE, path: `${OTHER_HOUSE}/${FILE}.webp`, position: 0 }];
    const fake = fakePhotoClient({ houses: ownHouses, photos: foreign, objects: [foreign[0]!.path] });
    const result = await deletePhoto(
      { supabase: fake.client, user: HOST },
      { houseId: OTHER_HOUSE, photoId: PHOTO_ID },
    );

    expect(result).toEqual({ status: "error", message: PHOTO_MESSAGES.houseNotFound });
    expect(fake.photos).toHaveLength(1);
    expect(fake.objects.size).toBe(1);
  });

  it("una foto que no es de esa casa o ya no existe da un mensaje claro", async () => {
    const fake = fakePhotoClient({ houses: ownHouses, photos: [], objects: [] });
    expect(await deletePhoto({ supabase: fake.client, user: HOST }, input)).toEqual({
      status: "error",
      message: PHOTO_MESSAGES.photoNotFound,
    });
  });

  it("sin sesión o con rol guest se rechaza", async () => {
    for (const [user, message] of [
      [null, PHOTO_MESSAGES.signInRequired],
      [GUEST, PHOTO_MESSAGES.onlyHosts],
    ] as const) {
      const fake = fakePhotoClient({ houses: ownHouses, photos, objects: [PATH] });
      expect(await deletePhoto({ supabase: fake.client, user }, input)).toEqual({ status: "error", message });
      expect(fake.photos).toHaveLength(1);
    }
  });

  it("D-03: valida la entrada con zod", async () => {
    for (const bad of [null, {}, { houseId: HOUSE }, { houseId: HOUSE, photoId: "1" }, { houseId: "x", photoId: PHOTO_ID }]) {
      const fake = fakePhotoClient({ houses: ownHouses, photos, objects: [PATH] });
      expect(await deletePhoto({ supabase: fake.client, user: HOST }, bad)).toEqual({
        status: "error",
        message: PHOTO_MESSAGES.invalidRequest,
      });
      expect(fake.calls).toEqual([]);
    }
  });
});
