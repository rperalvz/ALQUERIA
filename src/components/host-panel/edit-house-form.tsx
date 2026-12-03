"use client";

import Link from "next/link";
import { useActionState } from "react";

import { FormMessage } from "@/components/auth/form-field";
import { HOST_HOME_PATH } from "@/lib/auth/access";
import { HouseFormFields } from "@/components/host-panel/house-form-fields";
import { updateHouseAction } from "@/lib/houses/actions";
import { EDIT_HOUSE_ID_FIELD } from "@/lib/houses/edit";
import type { PublishFormValues } from "@/lib/houses/publish-form-state";
import { INITIAL_PUBLISH_STATE } from "@/lib/houses/publish-form-state";

type EditHouseFormProps = Readonly<{
  houseId: string;
  /** Valores actuales de la casa, con los que se precarga el formulario. */
  initialValues: PublishFormValues;
}>;

/**
 * Formulario de editar casa (solo anfitriones; lo decide el servidor). Mismos
 * campos que publicar, precargados con los valores actuales. Sin JavaScript
 * también funciona: es un `<form action>` y la action devuelve lo escrito si
 * hay errores. El id de la casa viaja en un campo oculto, pero no se fía de él:
 * la action lo valida y la RLS de UPDATE exige que la casa sea del anfitrión.
 */
export function EditHouseForm({ houseId, initialValues }: EditHouseFormProps) {
  const [state, formAction, pending] = useActionState(updateHouseAction, INITIAL_PUBLISH_STATE);
  const errors = state.status === "error" ? state.fieldErrors : {};
  const values = state.status === "error" ? state.values : initialValues;

  return (
    <form action={formAction} noValidate className="flex flex-col gap-5">
      <input type="hidden" name={EDIT_HOUSE_ID_FIELD} value={houseId} />
      <FormMessage message={state.status === "error" ? state.message : null} />

      <p
        id="edit-house-note"
        className="rounded-md border border-stone-200 bg-stone-50 p-3 text-sm text-stone-700"
      >
        Cambiar el precio o el número máximo de huéspedes solo afecta a las reservas nuevas: las
        reservas que ya existen conservan el precio total con el que se hicieron.
      </p>

      <HouseFormFields values={values} errors={errors} />

      <div className="flex flex-wrap items-center gap-4">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-emerald-700 px-4 py-2 font-medium text-white hover:bg-emerald-800 disabled:cursor-wait disabled:opacity-70"
        >
          {pending ? "Guardando…" : "Guardar cambios"}
        </button>
        <Link href={HOST_HOME_PATH} className="text-sm font-medium text-emerald-800 underline">
          Cancelar
        </Link>
      </div>
    </form>
  );
}
