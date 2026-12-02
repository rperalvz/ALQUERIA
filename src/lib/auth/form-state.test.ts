import { describe, expect, it } from "vitest";

import { firstFieldErrors, pickTextValues } from "@/lib/auth/form-state";
import { signUpSchema } from "@/lib/auth/schemas";

describe("firstFieldErrors", () => {
  it("devuelve el primer mensaje de cada campo conocido", () => {
    const result = signUpSchema.safeParse({ email: "", password: "1", fullName: "", role: "x" });
    expect(result.success).toBe(false);
    if (result.success) return;

    const errors = firstFieldErrors(result.error, ["email", "password", "fullName", "role"]);
    expect(errors).toEqual({
      email: "Escribe tu email.",
      password: "La contraseña debe tener al menos 8 caracteres.",
      fullName: "Escribe tu nombre completo.",
      role: "Elige si eres anfitrión o inquilino.",
    });
  });

  it("ignora los campos que no se piden", () => {
    const result = signUpSchema.safeParse({ email: "", password: "1", fullName: "", role: "x" });
    if (result.success) throw new Error("debería fallar");
    expect(firstFieldErrors(result.error, ["role"])).toEqual({
      role: "Elige si eres anfitrión o inquilino.",
    });
  });
});

describe("pickTextValues", () => {
  it("copia solo los campos pedidos que son texto", () => {
    expect(
      pickTextValues(
        { email: "ana@example.com", password: "secreta", role: new File([], "x") },
        ["email", "role"],
      ),
    ).toEqual({ email: "ana@example.com" });
  });
});
