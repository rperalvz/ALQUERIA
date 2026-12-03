import { describe, expect, it } from "vitest";

import { readFormFields, signInSchema, signUpSchema, utf8Length } from "@/lib/auth/schemas";

const VALID_SIGN_UP = {
  email: "ana@example.com",
  password: "una-clave-segura",
  fullName: "Ana Pérez",
  role: "host",
};

function signUpErrors(input: Record<string, unknown>) {
  const result = signUpSchema.safeParse(input);
  expect(result.success).toBe(false);
  return result.success ? {} : Object.fromEntries(
    result.error.issues.map((issue) => [String(issue.path[0]), issue.message]),
  );
}

describe("signUpSchema", () => {
  it("acepta un registro válido y normaliza email y nombre", () => {
    const result = signUpSchema.parse({
      ...VALID_SIGN_UP,
      email: "  Ana@Example.COM ",
      fullName: "  Ana Pérez  ",
    });
    expect(result).toEqual({
      email: "ana@example.com",
      password: "una-clave-segura",
      fullName: "Ana Pérez",
      role: "host",
    });
  });

  it("acepta una vuelta opcional y la ignora si es demasiado larga o no es texto", () => {
    expect(signUpSchema.parse({ ...VALID_SIGN_UP, next: "/casas/abc" }).next).toBe("/casas/abc");
    expect(signUpSchema.parse(VALID_SIGN_UP).next).toBeUndefined();
    expect(signUpSchema.parse({ ...VALID_SIGN_UP, next: `/${"a".repeat(2048)}` }).next).toBeUndefined();
    expect(signUpSchema.parse({ ...VALID_SIGN_UP, next: new File([], "x") }).next).toBeUndefined();
  });

  it("acepta los dos roles", () => {
    expect(signUpSchema.parse({ ...VALID_SIGN_UP, role: "guest" }).role).toBe("guest");
    expect(signUpSchema.parse({ ...VALID_SIGN_UP, role: "host" }).role).toBe("host");
  });

  it("exige el rol y rechaza roles desconocidos", () => {
    expect(signUpErrors({ ...VALID_SIGN_UP, role: undefined }).role).toBe(
      "Elige si eres anfitrión o inquilino.",
    );
    expect(signUpErrors({ ...VALID_SIGN_UP, role: "admin" }).role).toBe(
      "Elige si eres anfitrión o inquilino.",
    );
  });

  it("exige el nombre completo (no vale solo con espacios)", () => {
    expect(signUpErrors({ ...VALID_SIGN_UP, fullName: undefined }).fullName).toBe(
      "Escribe tu nombre completo.",
    );
    expect(signUpErrors({ ...VALID_SIGN_UP, fullName: "   " }).fullName).toBe(
      "Escribe tu nombre completo.",
    );
  });

  it("limita el nombre a 100 caracteres como la base de datos", () => {
    expect(signUpSchema.safeParse({ ...VALID_SIGN_UP, fullName: "a".repeat(100) }).success).toBe(
      true,
    );
    expect(signUpErrors({ ...VALID_SIGN_UP, fullName: "a".repeat(101) }).fullName).toMatch(
      /100 caracteres/,
    );
  });

  it("exige un email válido", () => {
    expect(signUpErrors({ ...VALID_SIGN_UP, email: "" }).email).toBe("Escribe tu email.");
    expect(signUpErrors({ ...VALID_SIGN_UP, email: "no-es-un-email" }).email).toMatch(
      /email válido/,
    );
  });

  it("exige una contraseña de 8 a 72 caracteres", () => {
    expect(signUpErrors({ ...VALID_SIGN_UP, password: "1234567" }).password).toMatch(
      /al menos 8/,
    );
    expect(signUpErrors({ ...VALID_SIGN_UP, password: "a".repeat(73) }).password).toMatch(
      /más de 72/,
    );
    expect(signUpSchema.safeParse({ ...VALID_SIGN_UP, password: "a".repeat(72) }).success).toBe(
      true,
    );
  });

  it("limita la contraseña a 72 bytes (las tildes ocupan 2)", () => {
    expect(utf8Length("ñ")).toBe(2);
    expect(signUpSchema.safeParse({ ...VALID_SIGN_UP, password: "ñ".repeat(36) }).success).toBe(
      true,
    );
    expect(signUpErrors({ ...VALID_SIGN_UP, password: "ñ".repeat(37) }).password).toMatch(
      /demasiado larga/,
    );
  });

  it("rechaza valores que no son texto (p. ej. archivos)", () => {
    const file = new File(["x"], "x.txt");
    expect(signUpSchema.safeParse({ ...VALID_SIGN_UP, fullName: file }).success).toBe(false);
  });
});

describe("signInSchema", () => {
  it("acepta email y contraseña, con vuelta opcional", () => {
    expect(
      signInSchema.parse({ email: "Ana@Example.com", password: "x", next: "/anfitrion" }),
    ).toEqual({ email: "ana@example.com", password: "x", next: "/anfitrion" });
    expect(signInSchema.parse({ email: "ana@example.com", password: "x" }).next).toBeUndefined();
  });

  it("exige email y contraseña", () => {
    const result = signInSchema.safeParse({ email: "", password: "" });
    expect(result.success).toBe(false);
    if (!result.success) {
      const fields = result.error.issues.map((issue) => issue.path[0]);
      expect(fields).toContain("email");
      expect(fields).toContain("password");
    }
  });

  it("ignora una vuelta demasiado larga o que no es texto, sin fallar", () => {
    expect(
      signInSchema.parse({ email: "a@b.es", password: "x", next: `/${"a".repeat(2048)}` }).next,
    ).toBeUndefined();
    expect(
      signInSchema.parse({ email: "a@b.es", password: "x", next: new File([], "x") }).next,
    ).toBeUndefined();
  });
});

describe("readFormFields", () => {
  it("lee los campos pedidos y deja undefined los ausentes", () => {
    const formData = new FormData();
    formData.set("email", "ana@example.com");
    formData.set("otro", "ignorado");
    expect(readFormFields(formData, ["email", "password"])).toEqual({
      email: "ana@example.com",
      password: undefined,
    });
  });
});
