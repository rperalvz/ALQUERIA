"use client";

import { useActionState } from "react";

import { FormField, FormMessage } from "@/components/auth/form-field";
import { signUp } from "@/lib/auth/actions";
import { INITIAL_SIGN_UP_STATE } from "@/lib/auth/form-state";
import { ROLES, ROLE_LABELS } from "@/lib/auth/roles";
import {
  FULL_NAME_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from "@/lib/auth/limits";

const ROLE_DESCRIPTIONS = {
  host: "Publico casas y gestiono sus reservas.",
  guest: "Busco, reservo y valoro casas.",
} as const;

type SignUpFormProps = Readonly<{
  /** Ruta interna (ya validada) a la que volver tras registrarse; "" si no hay. */
  next: string;
}>;

export function SignUpForm({ next }: SignUpFormProps) {
  const [state, formAction, pending] = useActionState(signUp, INITIAL_SIGN_UP_STATE);
  const roleError = state.fieldErrors.role;

  return (
    <form action={formAction} noValidate className="flex flex-col gap-4">
      <FormMessage message={state.message} />
      <input type="hidden" name="next" value={next} />
      <FormField
        id="fullName"
        name="fullName"
        type="text"
        label="Nombre completo"
        autoComplete="name"
        required
        maxLength={FULL_NAME_MAX_LENGTH}
        defaultValue={state.values.fullName ?? ""}
        error={state.fieldErrors.fullName}
      />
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
        autoComplete="new-password"
        required
        minLength={PASSWORD_MIN_LENGTH}
        maxLength={PASSWORD_MAX_LENGTH}
        hint={`Entre ${PASSWORD_MIN_LENGTH} y ${PASSWORD_MAX_LENGTH} caracteres.`}
        error={state.fieldErrors.password}
      />
      <fieldset
        className="flex flex-col gap-2"
        aria-describedby={roleError ? "role-error" : undefined}
      >
        <legend className="mb-1 text-sm font-medium text-stone-800">
          ¿Cómo vas a usar la aplicación?
        </legend>
        {ROLES.map((role) => (
          <label
            key={role}
            className="flex cursor-pointer items-start gap-3 rounded-md border border-stone-300 bg-white p-3 has-[:checked]:border-emerald-600 has-[:checked]:bg-emerald-50"
          >
            <input
              type="radio"
              name="role"
              value={role}
              required
              defaultChecked={state.values.role === role}
              className="mt-1 accent-emerald-700"
            />
            <span>
              <span className="block font-medium text-stone-900">{ROLE_LABELS[role]}</span>
              <span className="block text-sm text-stone-600">{ROLE_DESCRIPTIONS[role]}</span>
            </span>
          </label>
        ))}
        <p className="text-xs text-stone-500">El rol no se puede cambiar después.</p>
        {roleError ? (
          <p id="role-error" className="text-sm text-red-700">
            {roleError}
          </p>
        ) : null}
      </fieldset>
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-emerald-700 px-4 py-2 font-medium text-white hover:bg-emerald-800 disabled:cursor-wait disabled:opacity-70"
      >
        {pending ? "Creando la cuenta…" : "Crear cuenta"}
      </button>
    </form>
  );
}
