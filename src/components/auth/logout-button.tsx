"use client";

import { useActionState } from "react";

import { signOut } from "@/lib/auth/actions";
import { INITIAL_LOGOUT_STATE } from "@/lib/auth/form-state";

/** Botón "Salir". Es cliente solo para mostrar el error si falla. */
export function LogoutButton() {
  const [state, formAction, pending] = useActionState(signOut, INITIAL_LOGOUT_STATE);

  return (
    <form action={formAction} className="flex items-center gap-2">
      <button
        type="submit"
        disabled={pending}
        className="rounded-md border border-stone-300 px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-100 disabled:cursor-wait disabled:opacity-70"
      >
        {pending ? "Saliendo…" : "Salir"}
      </button>
      {state.message ? (
        <p role="alert" className="text-sm text-red-700">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
