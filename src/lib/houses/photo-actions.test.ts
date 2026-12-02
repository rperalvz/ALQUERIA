import { beforeEach, describe, expect, it, vi } from "vitest";

const revalidatePath = vi.hoisted(() => vi.fn());
const redirect = vi.hoisted(() =>
  vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
);
const getCurrentUser = vi.hoisted(() => vi.fn());
const createClient = vi.hoisted(() => vi.fn(async () => ({ fake: "client" })));
const registerPhoto = vi.hoisted(() => vi.fn());
const deletePhoto = vi.hoisted(() => vi.fn());

vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser }));
vi.mock("@/lib/supabase/server", () => ({ createClient }));
vi.mock("@/lib/houses/photo-manage", () => ({ registerPhoto, deletePhoto }));

import { deletePhotoAction, registerPhotoAction } from "@/lib/houses/photo-actions";
import { PHOTO_MESSAGES } from "@/lib/houses/photo-errors";

const HOUSE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PHOTO = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const USER = { id: "11111111-1111-1111-1111-111111111111", role: "host", fullName: "Hugo", email: null };

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    data.set(name, value);
  }
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  getCurrentUser.mockResolvedValue(USER);
});

describe("registerPhotoAction", () => {
  it("delega en registerPhoto con el cliente y el usuario de la petición", async () => {
    registerPhoto.mockResolvedValue({ status: "ok", houseId: HOUSE });
    const input = { houseId: HOUSE, path: `${HOUSE}/x.webp` };

    const result = await registerPhotoAction(input);

    expect(result).toEqual({ status: "ok", houseId: HOUSE });
    expect(registerPhoto).toHaveBeenCalledWith({ supabase: { fake: "client" }, user: USER }, input);
  });

  it("al registrar, revalida la ficha, el catálogo, el panel y la página de fotos", async () => {
    registerPhoto.mockResolvedValue({ status: "ok", houseId: HOUSE });
    await registerPhotoAction({});

    const paths = revalidatePath.mock.calls.map(([path]) => path);
    expect(paths).toEqual([`/casas/${HOUSE}`, "/", "/anfitrion", `/anfitrion/casas/${HOUSE}/fotos`]);
  });

  it("si falla, devuelve el error sin revalidar", async () => {
    registerPhoto.mockResolvedValue({ status: "error", message: PHOTO_MESSAGES.limitReached });

    expect(await registerPhotoAction({})).toEqual({ status: "error", message: PHOTO_MESSAGES.limitReached });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("sin sesión pasa user = null (registerPhoto lo rechaza y limpia el objeto)", async () => {
    getCurrentUser.mockResolvedValue(null);
    registerPhoto.mockResolvedValue({ status: "error", message: PHOTO_MESSAGES.signInRequired });

    await registerPhotoAction({});
    expect(registerPhoto).toHaveBeenCalledWith({ supabase: { fake: "client" }, user: null }, {});
  });

  it("si no se puede leer el perfil, registerPhoto rechaza limpiando el objeto subido", async () => {
    getCurrentUser.mockRejectedValue(new Error("db"));
    registerPhoto.mockResolvedValue({ status: "error", message: PHOTO_MESSAGES.profileUnavailable });
    const input = { houseId: HOUSE, path: `${HOUSE}/x.webp` };

    expect(await registerPhotoAction(input)).toEqual({
      status: "error",
      message: PHOTO_MESSAGES.profileUnavailable,
    });
    expect(registerPhoto).toHaveBeenCalledWith(
      { supabase: { fake: "client" }, user: null, profileUnavailable: true },
      input,
    );
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("deletePhotoAction", () => {
  it("lee houseId y photoId del formulario y los pasa a deletePhoto", async () => {
    deletePhoto.mockResolvedValue({ status: "error", message: PHOTO_MESSAGES.photoNotFound });

    await deletePhotoAction({ status: "idle" }, form({ houseId: HOUSE, photoId: PHOTO }));
    expect(deletePhoto).toHaveBeenCalledWith(
      { supabase: { fake: "client" }, user: USER },
      { houseId: HOUSE, photoId: PHOTO },
    );
  });

  it("al borrar, revalida y redirige a la página de fotos con el aviso", async () => {
    deletePhoto.mockResolvedValue({ status: "ok", houseId: HOUSE, orphan: false });

    await expect(
      deletePhotoAction({ status: "idle" }, form({ houseId: HOUSE, photoId: PHOTO })),
    ).rejects.toThrow(`NEXT_REDIRECT:/anfitrion/casas/${HOUSE}/fotos?borrada=ok`);
    expect(revalidatePath).toHaveBeenCalledWith(`/casas/${HOUSE}`);
    expect(revalidatePath).toHaveBeenCalledWith("/");
  });

  it("si el archivo quedó huérfano, el aviso de la redirección lo indica", async () => {
    deletePhoto.mockResolvedValue({ status: "ok", houseId: HOUSE, orphan: true });

    await expect(
      deletePhotoAction({ status: "idle" }, form({ houseId: HOUSE, photoId: PHOTO })),
    ).rejects.toThrow("borrada=huerfana");
  });

  it("si falla, devuelve el error sin revalidar ni redirigir", async () => {
    deletePhoto.mockResolvedValue({ status: "error", message: PHOTO_MESSAGES.forbidden });

    expect(await deletePhotoAction({ status: "idle" }, form({ houseId: HOUSE, photoId: PHOTO }))).toEqual({
      status: "error",
      message: PHOTO_MESSAGES.forbidden,
    });
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("si no se puede leer el perfil, es un error controlado", async () => {
    getCurrentUser.mockRejectedValue(new Error("db"));

    expect(await deletePhotoAction({ status: "idle" }, form({ houseId: HOUSE, photoId: PHOTO }))).toEqual({
      status: "error",
      message: PHOTO_MESSAGES.profileUnavailable,
    });
    expect(deletePhoto).not.toHaveBeenCalled();
  });
});
