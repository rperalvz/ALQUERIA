"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";

import { FormMessage } from "@/components/auth/form-field";
import { cancelMyBooking } from "@/lib/bookings/actions";
import { INITIAL_CANCEL_STATE } from "@/lib/bookings/form-state";

type CancelBookingFormProps = Readonly<{
  bookingId: string;
  houseTitle: string;
  /** Fechas de la estancia en texto ("del … al …"), para los nombres accesibles. */
  stayLabel: string;
}>;

/**
 * Cancelar una reserva en dos pasos, sin `window.confirm`: el botón muestra
 * una confirmación en el propio componente y el foco se mueve a ella (y vuelve
 * al botón si se descarta). Solo se renderiza para reservas que se pueden
 * cancelar (C-02, lo decide el servidor); la Server Action y `cancel_booking`
 * lo vuelven a comprobar.
 */
export function CancelBookingForm({ bookingId, houseTitle, stayLabel }: CancelBookingFormProps) {
  const [state, formAction, pending] = useActionState(cancelMyBooking, INITIAL_CANCEL_STATE);
  const [confirming, setConfirming] = useState(false);
  const questionId = useId();
  const questionRef = useRef<HTMLParagraphElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  const interacted = useRef(false);

  // Mueve el foco al cambiar de paso (no en la carga inicial).
  useEffect(() => {
    if (!interacted.current) {
      return;
    }
    if (confirming) {
      questionRef.current?.focus();
    } else {
      openRef.current?.focus();
    }
  }, [confirming]);

  const toggle = (next: boolean) => {
    interacted.current = true;
    setConfirming(next);
  };

  const context = ` en ${houseTitle}, ${stayLabel}`;

  return (
    <div className="flex flex-col gap-3">
      <FormMessage message={state.status === "error" ? state.message : null} />

      {confirming ? (
        <form
          action={formAction}
          className="flex flex-col gap-3 rounded-md border border-amber-200 bg-amber-50 p-3"
        >
          <input type="hidden" name="bookingId" value={bookingId} />
          <p
            id={questionId}
            ref={questionRef}
            tabIndex={-1}
            className="text-sm text-amber-950 focus:outline-none"
          >
            ¿Seguro que quieres cancelar tu reserva en <strong>{houseTitle}</strong> {stayLabel}? Las
            fechas quedarán libres para otros huéspedes y no se puede deshacer.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={pending}
              aria-describedby={questionId}
              className="rounded-md bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800 disabled:cursor-wait disabled:opacity-70"
            >
              {pending ? "Cancelando…" : "Sí, cancelar la reserva"}
              <span className="sr-only">{context}</span>
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => toggle(false)}
              className="rounded-md border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-800 hover:bg-stone-50 disabled:opacity-70"
            >
              No, mantener la reserva
              <span className="sr-only">{context}</span>
            </button>
          </div>
        </form>
      ) : (
        <button
          ref={openRef}
          type="button"
          onClick={() => toggle(true)}
          className="self-start rounded-md border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-800 hover:bg-red-50"
        >
          Cancelar reserva
          <span className="sr-only">{context}</span>
        </button>
      )}
    </div>
  );
}
