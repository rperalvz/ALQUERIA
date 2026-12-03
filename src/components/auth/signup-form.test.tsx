import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SignUpForm } from "@/components/auth/signup-form";

describe("SignUpForm", () => {
  it("lleva la ruta de vuelta en un campo oculto", () => {
    const html = renderToStaticMarkup(<SignUpForm next="/casas/abc" />);
    expect(html).toMatch(/<input[^>]*type="hidden"[^>]*name="next"[^>]*value="\/casas\/abc"/);
  });

  it("sin vuelta, el campo oculto va vacío", () => {
    const html = renderToStaticMarkup(<SignUpForm next="" />);
    expect(html).toMatch(/<input[^>]*type="hidden"[^>]*name="next"[^>]*value=""/);
  });
});
