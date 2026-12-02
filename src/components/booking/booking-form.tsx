"use client";

import { useActionState, useState } from "react";

import { FormField, FormMessage } from "@/components/auth/form-field";
import { BookingConfirmation } from "@/components/booking/booking-confirmation";
import { PricePreview } from "@/components/booking/price-preview";
import { DateRangeFields, type DateRange } from "@/components/dates/date-range-fields";
import { bookHouse } from "@/lib/bookings/actions";
import { INITIAL_BOOKING_STATE } from "@/lib/bookings/form-state";
import { MAX_NIGHTS } from "@/lib/bookings/price";

type BookingFormProps = Readonly<{
  houseId: string;
  pricePerNight: number;
  maxGuests: number;
  /** Hoy en Europe/Madrid (AAAA-MM-DD), calculado en el servidor. */
  today: string;
}>;

/**
 * Formulario de reserva (solo para inquilinos; lo decide el servidor). Las
 * restricciones `min`/`max` y el encadenado de fechas (`DateRangeFields`) son
 * solo una ayuda: la Server Action lo valida todo de nuevo y la base de datos
 * lo garantiza.
 */
export function BookingForm({ houseId, pricePerNight, maxGuests, today }: BookingFormProps) {
  const [state, formAction, pending] = useActionState(bookHouse, INITIAL_BOOKING_STATE);
  const [range, setRange] = useState<DateRange>({ checkIn: "", checkOut: "" });
  const [guests, setGuests] = useState("1");

  if (state.status === "success") {
    return <BookingConfirmation booking={state.booking} />;
  }

  const errors = state.status === "error" ? state.fieldErrors : {};

  return (
    <form action={formAction} noValidate className="flex flex-col gap-4">
      <FormMessage message={state.status === "error" ? state.message : null} />
      <input type="hidden" name="houseId" value={houseId} />
      <div className="grid gap-4 sm:grid-cols-3">
        <DateRangeFields
          className="contents"
          today={today}
          maxNights={MAX_NIGHTS}
          required
          checkIn={{
            id: "booking-check-in",
            name: "checkIn",
            label: "Fecha de entrada",
            error: errors.checkIn,
          }}
          checkOut={{
            id: "booking-check-out",
            name: "checkOut",
            label: "Fecha de salida",
            error: errors.checkOut,
          }}
          onRangeChange={setRange}
        />
        <FormField
          id="booking-guests"
          name="guests"
          type="number"
          inputMode="numeric"
          label="Huéspedes"
          hint={`Máximo ${maxGuests}`}
          required
          min={1}
          max={maxGuests}
          step={1}
          value={guests}
          onChange={(event) => setGuests(event.target.value)}
          error={errors.guests}
        />
      </div>
      <PricePreview checkIn={range.checkIn} checkOut={range.checkOut} pricePerNight={pricePerNight} />
      <button
        type="submit"
        disabled={pending}
        className="self-start rounded-md bg-emerald-700 px-4 py-2 font-medium text-white hover:bg-emerald-800 disabled:cursor-wait disabled:opacity-70"
      >
        {pending ? "Reservando…" : "Confirmar reserva"}
      </button>
    </form>
  );
}
