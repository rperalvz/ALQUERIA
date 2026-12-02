import Link from "next/link";

import { formatMonthLong } from "@/lib/stats/format";
import {
  HOST_STATS_PATH,
  MAX_STATS_YEAR,
  MIN_STATS_YEAR,
  MONTH_PARAM,
  adjacentMonths,
  statsMonthHref,
} from "@/lib/stats/params";

type MonthSelectorProps = Readonly<{
  /** Mes que se está mostrando (`AAAA-MM`). */
  month: string;
  /** Mes actual en Europe/Madrid (`AAAA-MM`). */
  currentMonth: string;
}>;

/**
 * Selector de mes que funciona sin JavaScript:
 *   - enlaces «Mes anterior / siguiente» (y «Mes actual»), que funcionan en
 *     cualquier navegador;
 *   - un formulario GET con `<input type="month">` para saltar a cualquier mes.
 *     Donde el navegador no tiene selector de mes se ve como un campo de texto
 *     con el formato AAAA-MM. El servidor valida siempre `?mes=` (D-03).
 */
export function MonthSelector({ month, currentMonth }: MonthSelectorProps) {
  const { previous, next } = adjacentMonths(month);
  const linkClass =
    "rounded-md border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-emerald-800 hover:bg-stone-50";

  return (
    <nav
      aria-label="Elegir mes"
      className="flex flex-wrap items-end gap-3 rounded-md border border-stone-200 bg-white p-4"
    >
      {previous === null ? null : (
        <Link
          href={statsMonthHref(previous, currentMonth)}
          aria-label={`Mes anterior: ${formatMonthLong(previous)}`}
          className={linkClass}
        >
          ← Mes anterior
        </Link>
      )}

      <form method="get" action={HOST_STATS_PATH} className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1">
          <label htmlFor="stats-month" className="text-sm font-medium text-stone-800">
            Mes
          </label>
          <input
            id="stats-month"
            type="month"
            name={MONTH_PARAM}
            defaultValue={month}
            min={`${MIN_STATS_YEAR}-01`}
            max={`${MAX_STATS_YEAR}-12`}
            pattern="[0-9]{4}-[0-9]{2}"
            placeholder="AAAA-MM"
            className="rounded-md border border-stone-300 bg-white px-3 py-2 text-stone-900"
          />
        </div>
        <button
          type="submit"
          className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800"
        >
          Ver mes
        </button>
      </form>

      {next === null ? null : (
        <Link
          href={statsMonthHref(next, currentMonth)}
          aria-label={`Mes siguiente: ${formatMonthLong(next)}`}
          className={linkClass}
        >
          Mes siguiente →
        </Link>
      )}

      {month === currentMonth ? null : (
        <Link href={HOST_STATS_PATH} className="py-2 text-sm font-medium text-emerald-800 underline">
          Volver al mes actual
        </Link>
      )}
    </nav>
  );
}
