import { describe, expect, it } from "vitest";

import { houseTitle } from "@/lib/houses/page-title";
import type { HouseDetailResult } from "@/lib/houses/queries";

describe("houseTitle", () => {
  it("con la casa, usa su título", () => {
    const result = { status: "ok", house: { title: "Casa del Olivo" } } as unknown as HouseDetailResult;
    expect(houseTitle(result)).toBe("Casa del Olivo | Alquería");
  });

  it("id inexistente o inválido: «Casa no encontrada»", () => {
    expect(houseTitle({ status: "not_found" })).toBe("Casa no encontrada | Alquería");
  });

  it("fallo de lectura: título genérico, no «no encontrada»", () => {
    expect(houseTitle({ status: "error" })).toBe("Casa | Alquería");
  });
});
