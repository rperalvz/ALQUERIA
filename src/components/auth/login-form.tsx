"use client";

import { useActionState } from "react";

import { FormField, FormMessage } from "@/components/auth/form-field";
import { signIn } from "@/lib/auth/actions";
import { INITIAL_SIGN_IN_STATE } from "@/lib/auth/form-state";

type LoginFormProps = Readonly<{
  /** Ruta interna (ya validada) a la que volver tras entrar; "" si no hay. */
  next: string;
}>;

export function LoginForm({ next }: LoginFormProps) {
  const [state, formAction, pending] = useActionState(signIn, INITIAL_SIGN_IN_STATE);

  return (
    <form action={formAction} noValidate className="flex flex-col gap-4">
      <FormMessage message={state.message} />
      <input type="hidden" name="next" value={next} />
      <FormField
        id="email"
        name="email"
        type="email"
        label="Email"
        autoComplete="email"
        required
        defaultValue={state.values.email ?? ""}
        error={state.fieldErrors.email}
      />
      <FormField
        id="password"
        name="password"
        type="password"
        label="Contraseña"
        autoComplete="current-password"
        required
        error={state.fieldErrors.password}
      />
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-emerald-700 px-4 py-2 font-medium text-white hover:bg-emerald-800 disabled:cursor-wait disabled:opacity-70"
      >
        {pending ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
