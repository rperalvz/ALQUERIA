"use client";

import { useState } from "react";

import { maxCheckOut, minCheckOut, reconcileCheckOut } from "@/lib/date-range";

export type DateRange = Readonly<{ checkIn: string; checkOut: string }>;

/** Configuración de uno de los dos campos de fecha. */
export type DateFieldConfig = Readonly<{
  id: string;
  /** Nombre con el que se envía en el formulario. */
  name: string;
  label: string;
  /** Mensaje de error del servidor (se asocia al campo con aria-describedby). */
  error?: string | undefined;
}>;

type DateRangeFieldsProps = Readonly<{
  /** Hoy en Europe/Madrid (AAAA-MM-DD), calculado en el servidor. */
  today: string;
  checkIn: DateFieldConfig;
  checkOut: DateFieldConfig;
  defaultCheckIn?: string;
  defaultCheckOut?: string;
  /** Máximo de noches (fija el `max` de la salida). Sin límite si se omite. */
  maxNights?: number;
  required?: boolean;
  /** Se llama con el rango actual cada vez que cambia una de las fechas. */
  onRangeChange?: (range: DateRange) => void;
  className?: string;
  labelClassName?: string;
  inputClassName?: string;
}>;

const DEFAULT_LABEL_CLASS = "text-sm font-medium text-stone-800";
const DEFAULT_INPUT_CLASS =
  "rounded-md border border-stone-300 bg-white px-3 py-2 text-stone-900 shadow-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 aria-[invalid=true]:border-red-500";

/**
 * Fechas de entrada y salida encadenadas:
 *   - entrada: `min` = hoy (Madrid, viene del servidor);
 *   - salida: `min` = entrada + 1 (u hoy + 1 sin entrada) y, si hay límite,
 *     `max` = entrada + `maxNights`;
 *   - al cambiar la entrada, si la salida elegida deja de ser posible se vacía
 *     (ver `reconcileCheckOut`).
 *
 * Sin JavaScript sigue funcionando: los `name`, valores iniciales y `min`/`max`
 * se renderizan en el servidor. Es solo una ayuda: el servidor valida igual.
 */
export function DateRangeFields({
  today,
  checkIn: checkInField,
  checkOut: checkOutField,
  defaultCheckIn = "",
  defaultCheckOut = "",
  maxNights,
  required = false,
  onRangeChange,
  className,
  labelClassName = DEFAULT_LABEL_CLASS,
  inputClassName = DEFAULT_INPUT_CLASS,
}: DateRangeFieldsProps) {
  const [range, setRange] = useState<DateRange>({
    checkIn: defaultCheckIn,
    checkOut: defaultCheckOut,
  });

  function update(next: DateRange) {
    setRange(next);
    onRangeChange?.(next);
  }

  return (
    <div className={className}>
      <DateField
        field={checkInField}
        value={range.checkIn}
        min={today}
        required={required}
        labelClassName={labelClassName}
        inputClassName={inputClassName}
        onChange={(value) =>
          update({ checkIn: value, checkOut: reconcileCheckOut(value, range.checkOut, maxNights) })
        }
      />
      <DateField
        field={checkOutField}
        value={range.checkOut}
        min={minCheckOut(range.checkIn, today)}
        max={maxCheckOut(range.checkIn, maxNights)}
        required={required}
        labelClassName={labelClassName}
        inputClassName={inputClassName}
        onChange={(value) => update({ checkIn: range.checkIn, checkOut: value })}
      />
    </div>
  );
}

type DateFieldProps = Readonly<{
  field: DateFieldConfig;
  value: string;
  min: string;
  max?: string | undefined;
  required: boolean;
  labelClassName: string;
  inputClassName: string;
  onChange: (value: string) => void;
}>;

function DateField({
  field,
  value,
  min,
  max,
  required,
  labelClassName,
  inputClassName,
  onChange,
}: DateFieldProps) {
  const errorId = field.error ? `${field.id}-error` : undefined;

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={field.id} className={labelClassName}>
        {field.label}
      </label>
      <input
        id={field.id}
        name={field.name}
        type="date"
        value={value}
        min={min}
        max={max}
        required={required}
        aria-invalid={field.error ? true : undefined}
        aria-describedby={errorId}
        onChange={(event) => onChange(event.target.value)}
        className={inputClassName}
      />
      {field.error ? (
        <p id={errorId} className="text-sm text-red-700">
          {field.error}
        </p>
      ) : null}
    </div>
  );
}
