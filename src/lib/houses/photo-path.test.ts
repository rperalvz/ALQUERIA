import { describe, expect, it } from "vitest";

import {
  PHOTO_DELETED_PARAM,
  buildPhotoPath,
  housePhotosPath,
  isPhotoPathOfHouse,
  parsePhotoDeletedParam,
  photoDeletedPath,
} from "@/lib/houses/photo-path";

const HOUSE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const FILE = "00000000-0000-4000-8000-000000000001";

describe("buildPhotoPath", () => {
  it("es <houseId>/<uuid>.webp", () => {
    expect(buildPhotoPath(HOUSE, FILE)).toBe(`${HOUSE}/${FILE}.webp`);
  });
});

describe("isPhotoPathOfHouse", () => {
  it("acepta exactamente <houseId>/<uuid>.webp", () => {
    expect(isPhotoPathOfHouse(HOUSE, buildPhotoPath(HOUSE, FILE))).toBe(true);
  });

  it("compara el id de la casa sin distinguir mayúsculas", () => {
    expect(isPhotoPathOfHouse(HOUSE.toUpperCase(), buildPhotoPath(HOUSE, FILE))).toBe(true);
  });

  it.each([
    ["otra casa", `bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/${FILE}.webp`],
    ["subcarpeta", `${HOUSE}/sub/${FILE}.webp`],
    ["nombre que no es uuid", `${HOUSE}/1.webp`],
    ["otra extensión", `${HOUSE}/${FILE}.png`],
    ["doble extensión", `${HOUSE}/${FILE}.webp.webp`],
    ["sin carpeta", `${FILE}.webp`],
    ["recorrido de carpetas", `${HOUSE}/../${HOUSE}/${FILE}.webp`],
    ["mayúsculas en el archivo", `${HOUSE}/abcdef00-0000-4000-8000-00000000000a.webp`.replace("abcdef", "ABCDEF")],
    ["espacios", ` ${HOUSE}/${FILE}.webp`],
    ["salto de línea final", `${HOUSE}/${FILE}.webp\n`],
    ["vacía", ""],
  ])("rechaza %s", (_name, path) => {
    expect(isPhotoPathOfHouse(HOUSE, path)).toBe(false);
  });
});

describe("rutas de la página de fotos", () => {
  it("housePhotosPath", () => {
    expect(housePhotosPath(HOUSE)).toBe(`/anfitrion/casas/${HOUSE}/fotos`);
  });

  it("photoDeletedPath y parsePhotoDeletedParam hacen ida y vuelta", () => {
    expect(photoDeletedPath(HOUSE, false)).toBe(`/anfitrion/casas/${HOUSE}/fotos?${PHOTO_DELETED_PARAM}=ok`);
    expect(photoDeletedPath(HOUSE, true)).toBe(`/anfitrion/casas/${HOUSE}/fotos?${PHOTO_DELETED_PARAM}=huerfana`);
    expect(parsePhotoDeletedParam("ok")).toBe("ok");
    expect(parsePhotoDeletedParam("huerfana")).toBe("huerfana");
  });

  it("parsePhotoDeletedParam ignora lo que no es un aviso conocido", () => {
    expect(parsePhotoDeletedParam(undefined)).toBeNull();
    expect(parsePhotoDeletedParam("otra")).toBeNull();
    expect(parsePhotoDeletedParam(["ok", "ok"])).toBeNull();
  });
});
