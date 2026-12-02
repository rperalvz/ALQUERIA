"use client";

import { useActionState } from "react";

import { deletePhotoAction } from "@/lib/houses/photo-actions";
import { INITIAL_DELETE_PHOTO_STATE } from "@/lib/houses/photo-state";

type DeletePhotoFormProps = Readonly<{
  houseId: string;
  photoId: string;
  /** Nombre accesible de la foto, p. ej. «Foto 2». */
  label: string;
}>;

/**
 * Borrar una foto con confirmación. El paso de confirmación es un `<details>`
 * (funciona sin JavaScript). Si borra, la Server Action redirige a la página de
 * fotos con el aviso; si falla, el error se muestra aquí.
 */
export function DeletePhotoForm({ houseId, photoId, label }: DeletePhotoFormProps) {
  const [state, formAction, pending] = useActionState(deletePhotoAction, INITIAL_DELETE_PHOTO_STATE);

  return (
    <details className="rounded-md border border-stone-300 bg-white text-sm" open={state.status === "error"}>
      <summary className="cursor-pointer px-3 py-2 font-medium text-red-800 hover:bg-red-50">
        Borrar<span className="sr-only"> {label}</span>
      </summary>
      <form action={formAction} className="flex flex-col gap-2 border-t border-stone-200 p-3">
        <input type="hidden" name="houseId" value={houseId} />
        <input type="hidden" name="photoId" value={photoId} />
        <p className="text-stone-800">¿Borrar {label.toLowerCase()}? No se puede deshacer.</p>
        {state.status === "error" ? (
          <p role="alert" className="text-red-800">
            {state.message}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={pending}
          className="self-start rounded-md bg-red-700 px-3 py-2 font-medium text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? "Borrando…" : "Sí, borrar"}
        </button>
      </form>
    </details>
  );
}
