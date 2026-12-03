import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import {
  EDITABLE_HOUSE_SELECT,
  fetchEditableHouse,
  formatPriceInput,
  houseToFormValues,
  parseEditableHouseRow,
} from "@/lib/houses/edit-queries";
import { publishHouseSchema } from "@/lib/houses/publish-schema";

const HOUSE_ID = "f6eb4baa-d138-4540-823c-19956308bd60";
const HOST_ID = "11111111-1111-1111-1111-111111111111";

const row = {
  id: HOUSE_ID,
  title: "Casa del Olivo",
  description: "Tranquila",
  province: "Teruel",
  price_per_night: 85.5,
  max_guests: 4,
  bedrooms: 2,
  pets_allowed: true,
  has_pool: false,
  has_wifi: true,
};

type Result = Readonly<{ data: unknown; error: { message: string } | null }>;

function fakeClient(result: Result) {
  const calls: unknown[][] = [];
  const query = {
    select(columns: string) {
      calls.push(["select", columns]);
      return query;
    },
    eq(column: string, value: string) {
      calls.push(["eq", column, value]);
      return query;
    },
    maybeSingle: () => Promise.resolve(result),
  };
  const client = {
    from(table: string) {
      calls.push(["from", table]);
      return query;
    },
  };
  return { client: client as unknown as SupabaseClient, calls };
}

describe("parseEditableHouseRow", () => {
  it("convierte la fila (el precio puede llegar como texto numérico)", () => {
    expect(parseEditableHouseRow(row)).toEqual({
      id: HOUSE_ID,
      title: "Casa del Olivo",
      description: "Tranquila",
      province: "Teruel",
      pricePerNight: 85.5,
      maxGuests: 4,
      bedrooms: 2,
      petsAllowed: true,
      hasPool: false,
      hasWifi: true,
    });
    expect(parseEditableHouseRow({ ...row, price_per_night: "120.00" })?.pricePerNight).toBe(120);
  });

  it("una descripción nula es vacía; una fila malformada es null", () => {
    expect(parseEditableHouseRow({ ...row, description: null })?.description).toBe("");
    expect(parseEditableHouseRow({ ...row, max_guests: "4" })).toBeNull();
    expect(parseEditableHouseRow({ id: HOUSE_ID })).toBeNull();
    expect(parseEditableHouseRow(null)).toBeNull();
  });
});

describe("formatPriceInput", () => {
  it.each([
    [85.5, "85,50"],
    [120, "120"],
    [0.01, "0,01"],
    [10000, "10000"],
    [99.99, "99,99"],
  ])("%s se muestra como «%s»", (price, text) => {
    expect(formatPriceInput(price)).toBe(text);
  });

  it("lo que se muestra lo acepta el parser del formulario y da el mismo precio", () => {
    for (const price of [85.5, 120, 0.01, 10000, 99.99, 1234.56]) {
      const parsed = publishHouseSchema.shape.pricePerNight.parse(formatPriceInput(price));
      expect(parsed).toBe(price);
    }
  });
});

describe("houseToFormValues", () => {
  it("precarga todos los campos como texto y casillas", () => {
    const house = parseEditableHouseRow(row);
    expect(house).not.toBeNull();
    if (house === null) {
      return;
    }
    expect(houseToFormValues(house)).toEqual({
      title: "Casa del Olivo",
      description: "Tranquila",
      province: "Teruel",
      pricePerNight: "85,50",
      maxGuests: "4",
      bedrooms: "2",
      petsAllowed: true,
      hasPool: false,
      hasWifi: true,
    });
  });

  it("los valores precargados pasan el esquema de publicar tal cual (ida y vuelta)", () => {
    const house = parseEditableHouseRow(row);
    if (house === null) {
      throw new Error("fila de prueba inválida");
    }
    const values = houseToFormValues(house);
    const parsed = publishHouseSchema.parse({
      ...values,
      petsAllowed: values.petsAllowed ? "on" : undefined,
      hasPool: values.hasPool ? "on" : undefined,
      hasWifi: values.hasWifi ? "on" : undefined,
    });
    expect(parsed).toMatchObject({ pricePerNight: 85.5, maxGuests: 4, petsAllowed: true, hasPool: false });
  });
});

describe("fetchEditableHouse", () => {
  it("lee la casa filtrando por id y por anfitrión", async () => {
    const { client, calls } = fakeClient({ data: row, error: null });
    const result = await fetchEditableHouse(client, HOST_ID, HOUSE_ID);

    expect(result.status).toBe("ok");
    expect(calls).toContainEqual(["from", "houses"]);
    expect(calls).toContainEqual(["select", EDITABLE_HOUSE_SELECT]);
    expect(calls).toContainEqual(["eq", "id", HOUSE_ID]);
    expect(calls).toContainEqual(["eq", "host_id", HOST_ID]);
  });

  it("casa ajena o inexistente (sin fila): not_found", async () => {
    const { client } = fakeClient({ data: null, error: null });
    expect(await fetchEditableHouse(client, HOST_ID, HOUSE_ID)).toEqual({ status: "not_found" });
  });

  it("id que no es un UUID: not_found sin consultar la base de datos", async () => {
    const { client, calls } = fakeClient({ data: row, error: null });
    expect(await fetchEditableHouse(client, HOST_ID, "abc")).toEqual({ status: "not_found" });
    expect(calls).toEqual([]);
  });

  it("fallo de la consulta o fila malformada: error", async () => {
    const failing = fakeClient({ data: null, error: { message: "boom" } });
    expect(await fetchEditableHouse(failing.client, HOST_ID, HOUSE_ID)).toEqual({ status: "error" });
    const malformed = fakeClient({ data: { id: HOUSE_ID }, error: null });
    expect(await fetchEditableHouse(malformed.client, HOST_ID, HOUSE_ID)).toEqual({ status: "error" });
  });
});
