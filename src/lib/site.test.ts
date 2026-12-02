import { describe, expect, it } from "vitest";

import { SITE_NAME, buildPageTitle } from "@/lib/site";

describe("buildPageTitle", () => {
  it("devuelve solo el nombre del sitio si no hay título", () => {
    expect(buildPageTitle()).toBe(SITE_NAME);
  });

  it("devuelve solo el nombre del sitio si el título está vacío", () => {
    expect(buildPageTitle("   ")).toBe(SITE_NAME);
  });

  it("añade el nombre del sitio al título de la página", () => {
    expect(buildPageTitle("Mis reservas")).toBe("Mis reservas | Casas rurales");
  });

  it("recorta los espacios del título", () => {
    expect(buildPageTitle("  Catálogo  ")).toBe("Catálogo | Casas rurales");
  });
});
