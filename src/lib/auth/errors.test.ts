import { describe, expect, it } from "vitest";

import { AUTH_MESSAGES, authErrorMessage } from "@/lib/auth/errors";

describe("authErrorMessage", () => {
  it("credenciales incorrectas: mensaje claro que no revela si el email existe", () => {
    const message = authErrorMessage(
      { code: "invalid_credentials", status: 400, message: "Invalid login credentials" },
      "sign-in",
    );
    expect(message).toBe(AUTH_MESSAGES.invalidCredentials);
    expect(message).toBe("El email o la contraseña no son correctos.");
  });

  it("reconoce credenciales incorrectas sin código (servidores antiguos)", () => {
    expect(
      authErrorMessage({ status: 400, message: "Invalid login credentials" }, "sign-in"),
    ).toBe(AUTH_MESSAGES.invalidCredentials);
  });

  it("email ya registrado", () => {
    expect(authErrorMessage({ code: "user_already_exists", status: 422 }, "sign-up")).toBe(
      AUTH_MESSAGES.emailTaken,
    );
    expect(authErrorMessage({ code: "email_exists", status: 422 }, "sign-up")).toBe(
      AUTH_MESSAGES.emailTaken,
    );
    expect(
      authErrorMessage({ status: 400, message: "User already registered" }, "sign-up"),
    ).toBe(AUTH_MESSAGES.emailTaken);
  });

  it("contraseña débil", () => {
    expect(authErrorMessage({ code: "weak_password", status: 422 }, "sign-up")).toBe(
      AUTH_MESSAGES.weakPassword,
    );
  });

  it("email inválido y email sin confirmar", () => {
    expect(authErrorMessage({ code: "email_address_invalid", status: 400 }, "sign-up")).toBe(
      AUTH_MESSAGES.invalidEmail,
    );
    expect(authErrorMessage({ code: "email_not_confirmed", status: 400 }, "sign-in")).toBe(
      AUTH_MESSAGES.emailNotConfirmed,
    );
  });

  it("demasiados intentos (por código o por estado 429)", () => {
    expect(authErrorMessage({ code: "over_request_rate_limit", status: 429 }, "sign-in")).toBe(
      AUTH_MESSAGES.rateLimited,
    );
    expect(authErrorMessage({ code: "over_email_send_rate_limit" }, "sign-up")).toBe(
      AUTH_MESSAGES.rateLimited,
    );
    expect(authErrorMessage({ status: 429 }, "sign-up")).toBe(AUTH_MESSAGES.rateLimited);
  });

  it("registro desactivado", () => {
    expect(authErrorMessage({ code: "signup_disabled", status: 422 }, "sign-up")).toBe(
      AUTH_MESSAGES.signUpDisabled,
    );
  });

  it("sin respuesta del servidor: problema de conexión", () => {
    expect(authErrorMessage({ status: 0, message: "fetch failed" }, "sign-in")).toBe(
      AUTH_MESSAGES.network,
    );
    expect(authErrorMessage({ message: "fetch failed" }, "sign-up")).toBe(AUTH_MESSAGES.network);
  });

  it("error genérico del trigger u otros: mensaje genérico según la operación", () => {
    expect(
      authErrorMessage(
        { code: "unexpected_failure", status: 500, message: "Database error saving new user" },
        "sign-up",
      ),
    ).toBe(AUTH_MESSAGES.signUpFailed);
    expect(authErrorMessage({ code: "unexpected_failure", status: 500 }, "sign-in")).toBe(
      AUTH_MESSAGES.signInFailed,
    );
  });

  it("nunca devuelve el mensaje técnico del servidor", () => {
    const technical = "Database error saving new user";
    expect(authErrorMessage({ status: 500, message: technical }, "sign-up")).not.toContain(
      technical,
    );
  });
});
