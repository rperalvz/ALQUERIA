import { describe, expect, it } from "vitest";

import { PHOTO_MESSAGES, photoErrorMessage, type PhotoErrorLike } from "@/lib/houses/photo-errors";

describe("photoErrorMessage", () => {
  const cases: ReadonlyArray<readonly [string, PhotoErrorLike, string]> = [
    ["tamaño (413)", { statusCode: "413", message: "The object exceeded the maximum allowed size" }, PHOTO_MESSAGES.tooLarge],
    ["tamaño (solo mensaje)", { message: "Payload too large" }, PHOTO_MESSAGES.tooLarge],
    ["tipo (415)", { statusCode: 415, message: "mime type image/png is not supported" }, PHOTO_MESSAGES.wrongType],
    ["tipo (mensaje)", { message: "mime type image/gif is not supported" }, PHOTO_MESSAGES.wrongType],
    ["permiso (403 de Storage)", { statusCode: "403", message: "new row violates row-level security policy" }, PHOTO_MESSAGES.forbidden],
    ["permiso (status HTTP)", { status: 403, message: "Unauthorized" }, PHOTO_MESSAGES.forbidden],
    ["permiso (42501)", { code: "42501", message: "permission denied" }, PHOTO_MESSAGES.forbidden],
    ["sesión (401)", { statusCode: "401", message: "x" }, PHOTO_MESSAGES.sessionExpired],
    ["sesión (JWT caducado)", { code: "PGRST301", message: "JWT expired" }, PHOTO_MESSAGES.sessionExpired],
    ["sesión (PGRST303)", { code: "PGRST303", message: "x" }, PHOTO_MESSAGES.sessionExpired],
    ["objeto duplicado (409)", { statusCode: "409", message: "The resource already exists" }, PHOTO_MESSAGES.duplicate],
    ["posición ocupada (23505)", { code: "23505", message: "duplicate key value violates unique constraint" }, PHOTO_MESSAGES.conflict],
    ["red (fetch)", { message: "Failed to fetch" }, PHOTO_MESSAGES.network],
    ["red (Node)", { message: "fetch failed" }, PHOTO_MESSAGES.network],
    ["red (Safari)", { message: "Load failed" }, PHOTO_MESSAGES.network],
    ["genérico", { message: "algo raro" }, PHOTO_MESSAGES.generic],
    ["vacío", {}, PHOTO_MESSAGES.generic],
  ];

  it.each(cases)("%s", (_name, error, expected) => {
    expect(photoErrorMessage(error)).toBe(expected);
  });

  it("los mensajes están en castellano y no filtran detalles técnicos", () => {
    for (const message of Object.values(PHOTO_MESSAGES)) {
      expect(message).not.toMatch(/row-level|SQLSTATE|PGRST|undefined/i);
    }
  });
});
