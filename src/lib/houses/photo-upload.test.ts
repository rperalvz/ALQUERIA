import { describe, expect, it } from "vitest";

import { PHOTO_MESSAGES } from "@/lib/houses/photo-errors";
import { PHOTO_INPUT_MAX_BYTES } from "@/lib/houses/photo-limits";
import {
  checkSelection,
  uploadPhotos,
  type ConvertResult,
  type UploadDeps,
  type UploadInputFile,
} from "@/lib/houses/photo-upload";

const HOUSE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const jpeg = (name: string): UploadInputFile => ({ name, type: "image/jpeg", size: 1_000_000 });

/** Dependencias falsas que registran el orden de las llamadas. */
function fakeDeps(overrides: Partial<UploadDeps<UploadInputFile, string>> = {}) {
  const log: string[] = [];
  let counter = 0;
  const deps: UploadDeps<UploadInputFile, string> = {
    convert: async (file): Promise<ConvertResult<string>> => {
      log.push(`convert ${file.name}`);
      return { status: "ok", blob: `webp:${file.name}` };
    },
    upload: async (path, blob) => {
      log.push(`upload ${path} ${blob}`);
      return { error: null };
    },
    register: async ({ houseId, path }) => {
      log.push(`register ${path}`);
      return { status: "ok", houseId };
    },
    newId: () => `00000000-0000-4000-8000-00000000000${++counter}`,
    ...overrides,
  };
  return { deps, log };
}

describe("checkSelection", () => {
  it("pide elegir al menos una foto", () => {
    expect(checkSelection(0, 0)).toMatch(/al menos una/);
  });

  it("rechaza la selección que no cabe (máximo 10)", () => {
    expect(checkSelection(1, 10)).toBe(PHOTO_MESSAGES.limitReached);
    expect(checkSelection(3, 8)).toMatch(/Solo caben 2 fotos más/);
    expect(checkSelection(2, 9)).toMatch(/Solo caben 1 foto más/);
  });

  it("acepta la que llena la casa justo", () => {
    expect(checkSelection(10, 0)).toBeNull();
    expect(checkSelection(1, 9)).toBeNull();
  });
});

describe("uploadPhotos", () => {
  it("convierte, sube a <houseId>/<uuid>.webp y registra, en ese orden", async () => {
    const { deps, log } = fakeDeps();
    const summary = await uploadPhotos(deps, { houseId: HOUSE, files: [jpeg("a.jpg")], existingCount: 0 });

    expect(summary).toEqual({ status: "done", outcomes: [{ name: "a.jpg", status: "ok" }] });
    const path = `${HOUSE}/00000000-0000-4000-8000-000000000001.webp`;
    expect(log).toEqual(["convert a.jpg", `upload ${path} webp:a.jpg`, `register ${path}`]);
  });

  it("procesa varias fotos una a una y avisa del progreso", async () => {
    const { deps, log } = fakeDeps();
    const progress: string[] = [];
    const summary = await uploadPhotos(deps, {
      houseId: HOUSE,
      files: [jpeg("a.jpg"), jpeg("b.jpg")],
      existingCount: 2,
      onProgress: (index, total) => progress.push(`${index}/${total}`),
    });

    expect(summary.status === "done" && summary.outcomes.map((o) => o.status)).toEqual(["ok", "ok"]);
    expect(progress).toEqual(["1/2", "2/2"]);
    expect(log.filter((line) => line.startsWith("register"))).toHaveLength(2);
  });

  it("rechaza la selección entera si no cabe, sin convertir ni subir nada", async () => {
    const { deps, log } = fakeDeps();
    const summary = await uploadPhotos(deps, {
      houseId: HOUSE,
      files: [jpeg("a.jpg"), jpeg("b.jpg")],
      existingCount: 9,
    });

    expect(summary.status).toBe("rejected");
    expect(log).toEqual([]);
  });

  it("un archivo de tipo o tamaño no válido no se convierte ni se sube", async () => {
    const { deps, log } = fakeDeps();
    const summary = await uploadPhotos(deps, {
      houseId: HOUSE,
      files: [
        { name: "doc.pdf", type: "application/pdf", size: 10 },
        { name: "enorme.png", type: "image/png", size: PHOTO_INPUT_MAX_BYTES + 1 },
        { name: "vacia.png", type: "image/png", size: 0 },
      ],
      existingCount: 0,
    });

    expect(summary).toEqual({
      status: "done",
      outcomes: [
        { name: "doc.pdf", status: "error", message: PHOTO_MESSAGES.wrongType },
        { name: "enorme.png", status: "error", message: PHOTO_MESSAGES.inputTooBig },
        { name: "vacia.png", status: "error", message: PHOTO_MESSAGES.emptyFile },
      ],
    });
    expect(log).toEqual([]);
  });

  it("si la conversión falla (error o excepción) no sube nada", async () => {
    for (const convert of [
      async (): Promise<ConvertResult<string>> => ({ status: "error", message: PHOTO_MESSAGES.cannotCompress }),
      async (): Promise<ConvertResult<string>> => {
        throw new Error("boom");
      },
    ]) {
      const { deps, log } = fakeDeps({ convert });
      const summary = await uploadPhotos(deps, { houseId: HOUSE, files: [jpeg("a.jpg")], existingCount: 0 });
      expect(summary.status === "done" && summary.outcomes[0]?.status).toBe("error");
      expect(log).toEqual([]);
    }
  });

  it("si Storage rechaza la subida, traduce el error y no registra nada", async () => {
    const { deps, log } = fakeDeps({
      upload: async () => ({ error: { statusCode: "403", message: "new row violates row-level security policy" } }),
    });
    const summary = await uploadPhotos(deps, { houseId: HOUSE, files: [jpeg("a.jpg")], existingCount: 0 });

    expect(summary).toEqual({
      status: "done",
      outcomes: [{ name: "a.jpg", status: "error", message: PHOTO_MESSAGES.forbidden }],
    });
    expect(log.some((line) => line.startsWith("register"))).toBe(false);
  });

  it("un fallo de red al subir (excepción) da el mensaje de red", async () => {
    const { deps } = fakeDeps({
      upload: async () => {
        throw new TypeError("Failed to fetch");
      },
    });
    const summary = await uploadPhotos(deps, { houseId: HOUSE, files: [jpeg("a.jpg")], existingCount: 0 });
    expect(summary.status === "done" && summary.outcomes[0]).toEqual({
      name: "a.jpg",
      status: "error",
      message: PHOTO_MESSAGES.network,
    });
  });

  it("si la Server Action rechaza el registro, muestra su mensaje (ella ya borra el objeto)", async () => {
    const { deps } = fakeDeps({
      register: async () => ({ status: "error", message: PHOTO_MESSAGES.limitReached }),
    });
    const summary = await uploadPhotos(deps, { houseId: HOUSE, files: [jpeg("a.jpg")], existingCount: 0 });
    expect(summary.status === "done" && summary.outcomes[0]).toEqual({
      name: "a.jpg",
      status: "error",
      message: PHOTO_MESSAGES.limitReached,
    });
  });

  it("si la Server Action no responde, no da la foto por buena ni borra el objeto (podría dejar una fila rota)", async () => {
    const { deps, log } = fakeDeps({
      register: async () => {
        throw new Error("network");
      },
    });
    const summary = await uploadPhotos(deps, { houseId: HOUSE, files: [jpeg("a.jpg")], existingCount: 0 });
    expect(summary.status === "done" && summary.outcomes[0]).toEqual({
      name: "a.jpg",
      status: "error",
      message: PHOTO_MESSAGES.unconfirmed,
    });
    expect(log.filter((line) => line.startsWith("upload"))).toHaveLength(1);
  });

  it("un fallo no impide subir las demás fotos", async () => {
    let calls = 0;
    const { deps } = fakeDeps({
      upload: async () => ({ error: ++calls === 1 ? { message: "x" } : null }),
    });
    const summary = await uploadPhotos(deps, {
      houseId: HOUSE,
      files: [jpeg("a.jpg"), jpeg("b.jpg")],
      existingCount: 0,
    });
    expect(summary.status === "done" && summary.outcomes.map((o) => o.status)).toEqual(["error", "ok"]);
  });
});
