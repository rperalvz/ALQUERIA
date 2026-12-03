import Link from "next/link";
import type { ReactNode } from "react";

import { DeleteHouseForm } from "@/components/host-panel/delete-house-form";
import { HOST_HOME_PATH } from "@/lib/auth/access";
import { DELETE_MESSAGES } from "@/lib/houses/delete";
import { fetchDeletableHouse, type DeletableHouseResult } from "@/lib/houses/delete-queries";
import { createClient } from "@/lib/supabase/server";

type DeleteHouseProps = Readonly<{
  userId: string;
  params: Promise<{ id: string }>;
}>;

/**
 * Casa del anfitrión a eliminar, leída en el servidor con su sesión. Lee
 * `params` y cookies: debe renderizarse dentro de un `<Suspense>` (cacheComponents).
 */
export async function DeleteHouse({ userId, params }: DeleteHouseProps) {
  const { id } = await params;
  const supabase = await createClient();
  const result = await fetchDeletableHouse(supabase, userId, id);
  return <DeleteHouseView result={result} />;
}

/** Vista de la confirmación (sin acceso a datos, para poder testearla). */
export function DeleteHouseView({ result }: Readonly<{ result: DeletableHouseResult }>) {
  if (result.status === "error") {
    return <Notice tone="error">{DELETE_MESSAGES.loadFailed}</Notice>;
  }
  if (result.status === "not_found") {
    return <Notice tone="info">{DELETE_MESSAGES.houseNotFound}</Notice>;
  }

  const { house } = result;
  if (house.hasBookings) {
    return (
      <div className="flex max-w-2xl flex-col gap-4">
        <p className="text-stone-700">
          No se puede eliminar «<span className="font-medium">{house.title}</span>».
        </p>
        <p role="status" className="rounded-md border border-amber-300 bg-amber-50 p-4 text-amber-950">
          {DELETE_MESSAGES.hasBookings} Las reservas, también las canceladas, no se borran: forman
          parte de las estadísticas y del historial de tus inquilinos.
        </p>
        <Link href={HOST_HOME_PATH} className="self-start font-medium text-emerald-800 underline">
          Volver al panel
        </Link>
      </div>
    );
  }

  return (
    <div className="flex max-w-2xl flex-col gap-5">
      <p className="text-stone-700">
        Vas a eliminar «<span className="font-medium">{house.title}</span>».
      </p>
      <div
        role="alert"
        className="flex flex-col gap-2 rounded-md border border-red-300 bg-red-50 p-4 text-red-900"
      >
        <p className="font-semibold">Esta acción es definitiva y no se puede deshacer.</p>
        <p>
          La casa desaparecerá del catálogo y de su ficha, y se borrarán también sus fotos y sus
          valoraciones. Si prefieres conservarla, pulsa «Cancelar» y no se borrará nada.
        </p>
      </div>
      <DeleteHouseForm houseId={house.id} />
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
