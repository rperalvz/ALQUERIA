"use client";

import { useActionState, type ReactNode } from "react";

import { FormField, FormMessage } from "@/components/auth/form-field";
import { publishHouseAction } from "@/lib/houses/actions";
import { PROVINCES } from "@/lib/houses/provinces";
import {
  HOUSE_BEDROOMS_MAX,
  HOUSE_DESCRIPTION_MAX_LENGTH,
  HOUSE_MAX_GUESTS_MAX,
  HOUSE_PRICE_MAX,
  HOUSE_TITLE_MAX_LENGTH,
} from "@/lib/houses/publish-limits";
import {
  EMPTY_PUBLISH_VALUES,
  INITIAL_PUBLISH_STATE,
} from "@/lib/houses/publish-form-state";

const CONTROL_CLASS =
  "rounded-md border border-stone-300 bg-white px-3 py-2 text-stone-900 shadow-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 aria-[invalid=true]:border-red-500";

type FieldShellProps = Readonly<{
  id: string;
  label: string;
  error: string | undefined;
  hint?: string;
  children: (describedBy: string | undefined) => ReactNode;
}>;

/** Etiqueta, ayuda y error accesibles de un control que no es un `<input>`. */
function FieldShell({ id, label, error, hint, children }: FieldShellProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-stone-800">
        {label}
      </label>
      {children(describedBy)}
      {hint ? (
        <p id={hintId} className="text-xs text-stone-500">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-sm text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}

const SERVICES = [
  { name: "petsAllowed", label: "Se admiten mascotas" },
  { name: "hasPool", label: "Tiene piscina" },
  { name: "hasWifi", label: "Tiene wifi" },
] as const;

/**
 * Formulario de publicar casa (solo anfitriones; lo decide el servidor). Los
 * atributos `min`/`max`/`maxLength` son solo una ayuda: la Server Action lo
 * valida todo de nuevo con zod y la base de datos garantiza H-01 y H-02.
 * Los campos son no controlados: se rellenan con lo devuelto por la action
 * (`values`) para no vaciarlos tras un error.
 */
export function PublishHouseForm() {
  const [state, formAction, pending] = useActionState(publishHouseAction, INITIAL_PUBLISH_STATE);
  const errors = state.status === "error" ? state.fieldErrors : {};
  const values = state.status === "error" ? state.values : EMPTY_PUBLISH_VALUES;

  return (
    <form action={formAction} noValidate className="flex flex-col gap-5">
      <FormMessage message={state.status === "error" ? state.message : null} />

      <FormField
        id="house-title"
        name="title"
        type="text"
        label="Título"
        required
        maxLength={HOUSE_TITLE_MAX_LENGTH}
        defaultValue={values.title}
        error={errors.title}
      />

      <FieldShell
        id="house-description"
        label="Descripción (opcional)"
        hint={`Hasta ${HOUSE_DESCRIPTION_MAX_LENGTH} caracteres.`}
        error={errors.description}
      >
        {(describedBy) => (
          <textarea
            id="house-description"
            name="description"
            rows={5}
            maxLength={HOUSE_DESCRIPTION_MAX_LENGTH}
            defaultValue={values.description}
            aria-invalid={errors.description ? true : undefined}
            aria-describedby={describedBy}
            className={CONTROL_CLASS}
          />
        )}
      </FieldShell>

      <FieldShell id="house-province" label="Provincia" error={errors.province}>
        {(describedBy) => (
          <select
            id="house-province"
            name="province"
            required
            defaultValue={values.province}
            aria-invalid={errors.province ? true : undefined}
            aria-describedby={describedBy}
            className={CONTROL_CLASS}
          >
            <option value="">Elige una provincia</option>
            {PROVINCES.map((province) => (
              <option key={province} value={province}>
                {province}
              </option>
            ))}
          </select>
        )}
      </FieldShell>

      <div className="grid gap-5 sm:grid-cols-3">
        <FormField
          id="house-price"
          name="pricePerNight"
          type="text"
          inputMode="decimal"
          label="Precio por noche (€)"
          hint={`Por ejemplo, 85 o 85,50. Máximo ${HOUSE_PRICE_MAX.toLocaleString("es-ES")} €.`}
          required
          defaultValue={values.pricePerNight}
          error={errors.pricePerNight}
        />
        <FormField
          id="house-max-guests"
          name="maxGuests"
          type="number"
          inputMode="numeric"
          label="Máximo de huéspedes"
          hint={`De 1 a ${HOUSE_MAX_GUESTS_MAX}.`}
          required
          min={1}
          max={HOUSE_MAX_GUESTS_MAX}
          step={1}
          defaultValue={values.maxGuests}
          error={errors.maxGuests}
        />
        <FormField
          id="house-bedrooms"
          name="bedrooms"
          type="number"
          inputMode="numeric"
          label="Dormitorios"
          hint={`De 1 a ${HOUSE_BEDROOMS_MAX}.`}
          required
          min={1}
          max={HOUSE_BEDROOMS_MAX}
          step={1}
          defaultValue={values.bedrooms}
          error={errors.bedrooms}
        />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium text-stone-800">Servicios</legend>
        {SERVICES.map(({ name, label }) => (
          <label key={name} className="flex items-center gap-3 text-stone-800">
            <input
              type="checkbox"
              name={name}
              defaultChecked={values[name]}
              className="size-4 accent-emerald-700"
            />
            {label}
          </label>
        ))}
      </fieldset>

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
