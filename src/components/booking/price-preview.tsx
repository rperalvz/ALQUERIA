import { computeStayPrice, formatCents, formatNights } from "@/lib/bookings/price";

type PricePreviewProps = Readonly<{
  checkIn: string;
  checkOut: string;
  pricePerNight: number;
}>;

/**
 * Desglose orientativo del precio (noches × precio por noche = total) con la
 * misma función pura que reproduce el cálculo del servidor (R-04). El total
 * real lo fija la base de datos al confirmar.
 */
export function PricePreview({ checkIn, checkOut, pricePerNight }: PricePreviewProps) {
  const price = computeStayPrice(checkIn, checkOut, pricePerNight);

  return (
    <div aria-live="polite" className="rounded-md bg-stone-50 p-3 text-sm text-stone-700">
      {price === null ? (
        <p>Elige las fechas de entrada y salida para ver el precio.</p>
      ) : (
        <>
          <p className="flex justify-between gap-4">
            <span>
              {formatNights(price.nights)} × {formatCents(price.pricePerNightCents)}
            </span>
            <span className="font-semibold text-stone-900">{formatCents(price.totalCents)}</span>
          </p>
          <p className="mt-1 text-xs text-stone-500">
            El total definitivo se calcula al confirmar la reserva.
          </p>
        </>
      )}
    </div>
  );
}
