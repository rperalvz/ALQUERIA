import { describe, expect, it } from "vitest";

import {
  GUEST_HOME_PATH,
  HOST_HOME_PATH,
  LOGIN_PATH,
  decideAccess,
  homePathForRole,
  loginPathFor,
  requiredRoleForPath,
  resolvePostLoginPath,
  SIGN_UP_PATH,
  safeRedirectPath,
  signUpPathFor,
} from "@/lib/auth/access";

// Rutas que, tras normalizar los segmentos de punto, se convierten en una URL
// de protocolo relativo ("//evil.com").
const DOT_SEGMENT_ATTACKS = [
  "/.//evil.com",
  "/..//evil.com",
  "/a/..//evil.com",
  "/%2e//evil.com",
  "/%2e%2e//evil.com",
  "/%2E%2E//evil.com",
  "/././/evil.com/anfitrion?x=1",
] as const;

describe("homePathForRole", () => {
  it("lleva al anfitrión a su panel y al inquilino a sus reservas", () => {
    expect(homePathForRole("host")).toBe(HOST_HOME_PATH);
    expect(homePathForRole("guest")).toBe(GUEST_HOME_PATH);
  });
});

describe("requiredRoleForPath", () => {
  it("exige host en el panel del anfitrión y sus subrutas", () => {
    expect(requiredRoleForPath("/anfitrion")).toBe("host");
    expect(requiredRoleForPath("/anfitrion/casas/nueva")).toBe("host");
  });

  it("exige guest en la zona del inquilino y sus subrutas", () => {
    expect(requiredRoleForPath("/mis-reservas")).toBe("guest");
    expect(requiredRoleForPath("/mis-reservas/123")).toBe("guest");
  });

  it("deja públicas el resto de rutas", () => {
    expect(requiredRoleForPath("/")).toBeNull();
    expect(requiredRoleForPath("/login")).toBeNull();
    expect(requiredRoleForPath("/casas/abc")).toBeNull();
  });

  it("no confunde rutas que solo empiezan igual", () => {
    expect(requiredRoleForPath("/anfitriones")).toBeNull();
    expect(requiredRoleForPath("/mis-reservas-antiguas")).toBeNull();
  });
});

describe("decideAccess", () => {
  it("permite a cualquiera (también sin sesión) una ruta pública", () => {
    expect(decideAccess(null, null)).toBe("allow");
    expect(decideAccess("host", null)).toBe("allow");
    expect(decideAccess("guest", null)).toBe("allow");
  });

  it("manda al login a un visitante en una zona privada", () => {
    expect(decideAccess(null, "host")).toBe("login");
    expect(decideAccess(null, "guest")).toBe("login");
  });

  it("deja entrar a cada rol en su zona", () => {
    expect(decideAccess("host", "host")).toBe("allow");
    expect(decideAccess("guest", "guest")).toBe("allow");
  });

  it("prohíbe a un guest el panel de host y viceversa", () => {
    expect(decideAccess("guest", "host")).toBe("forbidden");
    expect(decideAccess("host", "guest")).toBe("forbidden");
  });
});

describe("safeRedirectPath", () => {
  it("acepta rutas internas con query y hash", () => {
    expect(safeRedirectPath("/")).toBe("/");
    expect(safeRedirectPath("/anfitrion")).toBe("/anfitrion");
    expect(safeRedirectPath("/casas?province=Teruel&guests=2#fotos")).toBe(
      "/casas?province=Teruel&guests=2#fotos",
    );
  });

  it("normaliza segmentos . y ..", () => {
    expect(safeRedirectPath("/a/../anfitrion")).toBe("/anfitrion");
  });

  it.each([
    ["URL absoluta", "https://evil.com"],
    ["URL absoluta http", "http://evil.com/anfitrion"],
    ["protocolo relativo", "//evil.com"],
    ["protocolo relativo con ruta", "//evil.com/anfitrion"],
    ["barra invertida inicial", "/\\evil.com"],
    ["barras invertidas", "\\\\evil.com"],
    ["barra invertida en medio", "/anfitrion\\..\\x"],
    ["javascript:", "javascript:alert(1)"],
    ["data:", "data:text/html,hola"],
    ["ruta relativa", "anfitrion"],
    ["tabulador", "/\t/evil.com"],
    ["salto de línea", "/\n/evil.com"],
    ["cadena vacía", ""],
  ])("rechaza %s", (_label, value) => {
    expect(safeRedirectPath(value)).toBeNull();
  });

  it("rechaza valores que no son texto o demasiado largos", () => {
    expect(safeRedirectPath(undefined)).toBeNull();
    expect(safeRedirectPath(null)).toBeNull();
    expect(safeRedirectPath(["/anfitrion"])).toBeNull();
    expect(safeRedirectPath(`/${"a".repeat(2048)}`)).toBeNull();
  });

  it.each(DOT_SEGMENT_ATTACKS)(
    "rechaza %s (se normalizaría a protocolo relativo)",
    (value) => {
      expect(safeRedirectPath(value)).toBeNull();
    },
  );

  it("nunca devuelve una ruta de protocolo relativo", () => {
    for (const value of DOT_SEGMENT_ATTACKS) {
      expect(safeRedirectPath(value)?.startsWith("//") ?? false).toBe(false);
    }
  });

  it("mantiene codificados los caracteres que podrían formar otro host", () => {
    expect(safeRedirectPath("/%2F%2Fevil.com")).toBe("/%2F%2Fevil.com");
  });
});

describe("loginPathFor", () => {
  it("añade la ruta de vuelta codificada", () => {
    expect(loginPathFor("/anfitrion")).toBe(`${LOGIN_PATH}?next=%2Fanfitrion`);
    expect(loginPathFor("/mis-reservas?x=1")).toBe(`${LOGIN_PATH}?next=%2Fmis-reservas%3Fx%3D1`);
  });

  it.each(DOT_SEGMENT_ATTACKS)("no añade la vuelta %s", (value) => {
    expect(loginPathFor(value)).toBe(LOGIN_PATH);
  });

  it("no añade una vuelta insegura ni la portada", () => {
    expect(loginPathFor("//evil.com")).toBe(LOGIN_PATH);
    expect(loginPathFor("https://evil.com")).toBe(LOGIN_PATH);
    expect(loginPathFor("/")).toBe(LOGIN_PATH);
  });
});

describe("signUpPathFor", () => {
  it("añade la ruta de vuelta codificada", () => {
    expect(signUpPathFor("/casas/abc")).toBe(`${SIGN_UP_PATH}?next=%2Fcasas%2Fabc`);
  });

  it.each(DOT_SEGMENT_ATTACKS)("no añade la vuelta %s", (value) => {
    expect(signUpPathFor(value)).toBe(SIGN_UP_PATH);
  });

  it("no añade una vuelta insegura ni la portada", () => {
    expect(signUpPathFor("//evil.com")).toBe(SIGN_UP_PATH);
    expect(signUpPathFor("https://evil.com")).toBe(SIGN_UP_PATH);
    expect(signUpPathFor("/")).toBe(SIGN_UP_PATH);
  });
});

describe("resolvePostLoginPath", () => {
  it("vuelve a la página pedida si el rol puede verla", () => {
    expect(resolvePostLoginPath("/anfitrion", "host")).toBe("/anfitrion");
    expect(resolvePostLoginPath("/mis-reservas?x=1", "guest")).toBe("/mis-reservas?x=1");
    expect(resolvePostLoginPath("/casas/abc", "guest")).toBe("/casas/abc");
  });

  it("sin página pedida, o con la portada, va al panel del rol", () => {
    expect(resolvePostLoginPath(undefined, "host")).toBe(HOST_HOME_PATH);
    expect(resolvePostLoginPath("", "guest")).toBe(GUEST_HOME_PATH);
    expect(resolvePostLoginPath("/", "guest")).toBe(GUEST_HOME_PATH);
  });

  it("ignora una vuelta externa (open redirect)", () => {
    expect(resolvePostLoginPath("https://evil.com", "host")).toBe(HOST_HOME_PATH);
    expect(resolvePostLoginPath("//evil.com", "guest")).toBe(GUEST_HOME_PATH);
  });

  it.each(DOT_SEGMENT_ATTACKS)("ignora la vuelta %s (va al panel del rol)", (value) => {
    expect(resolvePostLoginPath(value, "host")).toBe(HOST_HOME_PATH);
    expect(resolvePostLoginPath(value, "guest")).toBe(GUEST_HOME_PATH);
  });

  it("no manda a un rol a la zona del otro", () => {
    expect(resolvePostLoginPath("/anfitrion", "guest")).toBe(GUEST_HOME_PATH);
    expect(resolvePostLoginPath("/mis-reservas", "host")).toBe(HOST_HOME_PATH);
  });

  it("no vuelve a las páginas de login o registro", () => {
    expect(resolvePostLoginPath("/login?next=%2Fanfitrion", "host")).toBe(HOST_HOME_PATH);
    expect(resolvePostLoginPath("/registro", "guest")).toBe(GUEST_HOME_PATH);
  });
});
