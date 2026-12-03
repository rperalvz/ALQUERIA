"use client";

import { useActionState } from "react";

import { FormMessage } from "@/components/auth/form-field";
import { HouseFormFields } from "@/components/host-panel/house-form-fields";
import { publishHouseAction } from "@/lib/houses/actions";
import {
  EMPTY_PUBLISH_VALUES,
  INITIAL_PUBLISH_STATE,
} from "@/lib/houses/publish-form-state";

/**
 * Formulario de publicar casa (solo anfitriones; lo decide el servidor). Los
 * campos son los de `HouseFormFields`, no controlados: se rellenan con lo
 * devuelto por la action (`values`) para no vaciarlos tras un error. La Server
 * Action lo valida todo de nuevo con zod y la base de datos garantiza H-01 y
 * H-02.
 */
export function PublishHouseForm() {
  const [state, formAction, pending] = useActionState(publishHouseAction, INITIAL_PUBLISH_STATE);
  const errors = state.status === "error" ? state.fieldErrors : {};
  const values = state.status === "error" ? state.values : EMPTY_PUBLISH_VALUES;

  return (
    <form action={formAction} noValidate className="flex flex-col gap-5">
      <FormMessage message={state.status === "error" ? state.message : null} />

      <HouseFormFields values={values} errors={errors} />

      <button
        type="submit"
        disabled={pending}
        className="self-start rounded-md bg-emerald-700 px-4 py-2 font-medium text-white hover:bg-emerald-800 disabled:cursor-wait disabled:opacity-70"
      >
        {pending ? "Publicando…" : "Publicar casa"}
      </button>
    </form>
  );
}
