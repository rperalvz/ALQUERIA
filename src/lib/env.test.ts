import { afterEach, describe, expect, it, vi } from "vitest";

import { EnvError, getSupabaseEnv, parseSupabaseEnv } from "@/lib/env";

const VALID = {
  NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "clave-anonima",
};

describe("parseSupabaseEnv", () => {
  it("devuelve la URL y la clave cuando el entorno es válido", () => {
    expect(parseSupabaseEnv(VALID)).toEqual({
      url: "https://example.supabase.co",
      anonKey: "clave-anonima",
    });
  });

  it("acepta http para un Supabase local", () => {
    expect(
      parseSupabaseEnv({
        ...VALID,
        NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
      }).url,
    ).toBe("http://127.0.0.1:54321");
  });

  it("recorta espacios alrededor de los valores", () => {
    expect(
      parseSupabaseEnv({
        NEXT_PUBLIC_SUPABASE_URL: "  https://example.supabase.co  ",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: " clave ",
      }),
    ).toEqual({ url: "https://example.supabase.co", anonKey: "clave" });
  });

  it("falla nombrando la URL si no está definida", () => {
    const parse = () =>
      parseSupabaseEnv({
        NEXT_PUBLIC_SUPABASE_ANON_KEY: VALID.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      });
    expect(parse).toThrow(EnvError);
    expect(parse).toThrow(/NEXT_PUBLIC_SUPABASE_URL: falta la variable/);
  });

  it("falla nombrando la URL si está vacía", () => {
    expect(() =>
      parseSupabaseEnv({ ...VALID, NEXT_PUBLIC_SUPABASE_URL: "   " }),
    ).toThrow(/NEXT_PUBLIC_SUPABASE_URL: falta la variable/);
  });

  it.each(["no-es-una-url", "example.supabase.co", "ftp://example.com"])(
    "falla nombrando la URL si no es válida (%s)",
    (value) => {
      expect(() =>
        parseSupabaseEnv({ ...VALID, NEXT_PUBLIC_SUPABASE_URL: value }),
      ).toThrow(/NEXT_PUBLIC_SUPABASE_URL: debe ser una URL válida/);
    },
  );

  it("falla nombrando la clave anónima si no está definida", () => {
    expect(() =>
      parseSupabaseEnv({
        NEXT_PUBLIC_SUPABASE_URL: VALID.NEXT_PUBLIC_SUPABASE_URL,
      }),
    ).toThrow(/NEXT_PUBLIC_SUPABASE_ANON_KEY: falta la variable/);
  });

  it("falla nombrando la clave anónima si está vacía", () => {
    expect(() =>
      parseSupabaseEnv({ ...VALID, NEXT_PUBLIC_SUPABASE_ANON_KEY: "" }),
    ).toThrow(/NEXT_PUBLIC_SUPABASE_ANON_KEY: falta la variable/);
  });

  it("nombra todas las variables problemáticas a la vez", () => {
    let message = "";
    try {
      parseSupabaseEnv({});
    } catch (error) {
      message = error instanceof Error ? error.message : "";
    }
    expect(message).toContain("NEXT_PUBLIC_SUPABASE_URL");
    expect(message).toContain("NEXT_PUBLIC_SUPABASE_ANON_KEY");
    expect(message).toContain(".env.example");
  });
});

describe("getSupabaseEnv", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("lee las variables de process.env", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", VALID.NEXT_PUBLIC_SUPABASE_URL);
    vi.stubEnv(
      "NEXT_PUBLIC_SUPABASE_ANON_KEY",
      VALID.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    );
    expect(getSupabaseEnv()).toEqual({
      url: VALID.NEXT_PUBLIC_SUPABASE_URL,
      anonKey: VALID.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    });
  });

  it("falla al llamarse si falta una variable en process.env", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", VALID.NEXT_PUBLIC_SUPABASE_URL);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", undefined);
    expect(() => getSupabaseEnv()).toThrow(/NEXT_PUBLIC_SUPABASE_ANON_KEY/);
  });
});
