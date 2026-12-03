"use client";

import Link from "next/link";
import { useActionState } from "react";

import { HOST_HOME_PATH } from "@/lib/auth/access";
import { DELETE_HOUSE_ID_FIELD } from "@/lib/houses/delete";
import { INITIAL_DELETE_HOUSE_STATE } from "@/lib/houses/delete-state";
import { deleteHouseAction } from "@/lib/houses/actions";

type DeleteHouseFormProps = Readonly<{ houseId: string }>;

/**
 * Confirmación de eliminar una casa (T18, H-03): botón «Eliminar definitivamente»
 * y enlace «Cancelar». Sin JavaScript también funciona: es un `<form action>`.
 * El id viaja en un campo oculto, pero la action no se fía de él: lo valida y la
 * RLS de DELETE exige que la casa sea del anfitrión. Si la action falla, el
 * error se muestra aquí; si elimina, redirige al panel con el aviso.
 */
export function DeleteHouseForm({ houseId }: DeleteHouseFormProps) {
  const [state, formAction, pending] = useActionState(deleteHouseAction, INITIAL_DELETE_HOUSE_STATE);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name={DELETE_HOUSE_ID_FIELD} value={houseId} />
      {state.status === "error" ? (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-red-800">
          {state.message}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-red-700 px-4 py-2 font-medium text-white hover:bg-red-800 disabled:cursor-wait disabled:opacity-70"
        >
          {pending ? "Eliminando…" : "Eliminar definitivamente"}
        </button>
        <Link href={HOST_HOME_PATH} className="text-sm font-medium text-emerald-800 underline">
          Cancelar
        </Link>
      </div>
    </form>
  );
}
