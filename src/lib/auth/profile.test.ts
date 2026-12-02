import { describe, expect, it } from "vitest";

import { parseProfileRow } from "@/lib/auth/profile";

describe("parseProfileRow", () => {
  it("convierte una fila válida de profiles", () => {
    expect(parseProfileRow({ id: "u1", full_name: "Ana", role: "guest" })).toEqual({
      id: "u1",
      fullName: "Ana",
      role: "guest",
    });
  });

  it("rechaza filas ausentes o con un rol desconocido", () => {
    expect(parseProfileRow(null)).toBeNull();
    expect(parseProfileRow({ id: "u1", full_name: "Ana", role: "admin" })).toBeNull();
    expect(parseProfileRow({ id: "u1", full_name: "Ana" })).toBeNull();
  });
});
