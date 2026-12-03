import Link from "next/link";
import type { ReactNode } from "react";

import { EditHouseForm } from "@/components/host-panel/edit-house-form";
import { HOST_HOME_PATH } from "@/lib/auth/access";
import { fetchEditableHouse, houseToFormValues, type EditableHouseResult } from "@/lib/houses/edit-queries";
import { deleteHousePath } from "@/lib/houses/delete";
import { EDIT_MESSAGES } from "@/lib/houses/publish-errors";
import { housePhotosPath } from "@/lib/houses/photo-path";
import { createClient } from "@/lib/supabase/server";

type EditHouseProps = Readonly<{
  userId: string;
  params: Promise<{ id: string }>;
}>;

/**
 * Casa del anfitrión a editar, leída en el servidor con su sesión. Lee `params`
 * y cookies: debe renderizarse dentro de un `<Suspense>` (cacheComponents).
 */
export async function EditHouse({ userId, params }: EditHouseProps) {
  const { id } = await params;
  const supabase = await createClient();
  const result = await fetchEditableHouse(supabase, userId, id);
  return <EditHouseView result={result} />;
}

/** Vista de la edición (sin acceso a datos, para poder testearla). */
export function EditHouseView({ result }: Readonly<{ result: EditableHouseResult }>) {
  if (result.status === "error") {
    return <Notice tone="error">{EDIT_MESSAGES.loadFailed}</Notice>;
  }
  if (result.status === "not_found") {
    return <Notice tone="info">{EDIT_MESSAGES.houseNotFound}</Notice>;
  }

  const { house } = result;
  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <p className="text-stone-700">
        Estás editando «<span className="font-medium">{house.title}</span>».{" "}
        <Link href={housePhotosPath(house.id)} className="font-medium text-emerald-800 underline">
          Gestionar las fotos
        </Link>
        {" · "}
        <Link href={`/casas/${house.id}`} className="font-medium text-emerald-800 underline">
          Ver la ficha de la casa
        </Link>
      </p>
      <EditHouseForm houseId={house.id} initialValues={houseToFormValues(house)} />
      <p className="border-t border-stone-200 pt-4 text-sm text-stone-700">
        ¿Ya no quieres esta casa?{" "}
        <Link href={deleteHousePath(house.id)} className="font-medium text-red-800 underline">
          Eliminar esta casa
        </Link>
      </p>
    </div>
  );
}

/** Aviso con enlace de vuelta al panel. */
function Notice({ tone, children }: Readonly<{ tone: "info" | "error"; children: ReactNode }>) {
  const classes =
    tone === "error"
      ? "border-red-200 bg-red-50 text-red-800"
      : "border-stone-200 bg-white text-stone-800";
  return (
    <div className={`flex flex-col gap-3 rounded-md border p-4 ${classes}`}>
      <p role={tone === "error" ? "alert" : "status"}>{children}</p>
      <Link href={HOST_HOME_PATH} className="self-start font-medium text-emerald-800 underline">
        Volver al panel
      </Link>
    </div>
  );
}
