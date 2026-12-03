import Link from "next/link";
import type { ReactNode } from "react";

import { BarChart } from "@/components/host-stats/bar-chart";
import { MonthSelector } from "@/components/host-stats/month-selector";
import { NEW_HOUSE_PATH } from "@/lib/houses/publish";
import { formatAverage } from "@/lib/reviews/stats";
import {
  SERIES_MONTHS,
  computeHostStats,
  type CancellationStats,
  type HostStats as HostStatsData,
  type MonthMetrics,
} from "@/lib/stats/aggregate";
import {
  NO_VALUE,
  formatCount,
  formatEuroCents,
  formatMonthLong,
  formatPercent,
} from "@/lib/stats/format";
import { currentMonthMadrid, monthsEndingAt } from "@/lib/stats/months";
import { MONTH_PARAM, parseMonthParam, type MonthSelection } from "@/lib/stats/params";
import { fetchHostStatsData } from "@/lib/stats/queries";
import { createClient } from "@/lib/supabase/server";

type SearchParams = Record<string, string | string[] | undefined>;

type HostStatsProps = Readonly<{
  userId: string;
  searchParams: Promise<SearchParams>;
}>;

/**
 * Estadísticas de las casas del anfitrión, leídas en el servidor con su
 * sesión (la RLS ya limita las reservas a las de sus casas; además se filtra
 * por `host_id`). Lee cookies y `searchParams`: debe renderizarse dentro de un
 * `<Suspense>` (cacheComponents).
 */
export async function HostStats({ userId, searchParams }: HostStatsProps) {
  const params = await searchParams;
  const supabase = await createClient();
  // Después de leer cookies: con cacheComponents, `new Date()` solo en render dinámico.
  const currentMonth = currentMonthMadrid();
  const selection = parseMonthParam(params[MONTH_PARAM], currentMonth);
  const data = await fetchHostStatsData(
    supabase,
    userId,
    monthsEndingAt(selection.month, SERIES_MONTHS),
  );

  const result: HostStatsViewResult =
    data.status === "ok"
      ? {
          status: "ok",
          stats: computeHostStats({
            hostId: userId,
            month: selection.month,
            houses: data.houses,
            bookings: data.bookings,
            reviews: data.reviews,
          }),
        }
      : data;

  return <HostStatsView result={result} selection={selection} currentMonth={currentMonth} />;
}

export type HostStatsViewResult =
  | Readonly<{ status: "error" }>
  | Readonly<{ status: "no-houses" }>
  | Readonly<{ status: "ok"; stats: HostStatsData }>;

type HostStatsViewProps = Readonly<{
  result: HostStatsViewResult;
  selection: MonthSelection;
  currentMonth: string;
}>;

/** Vista de las estadísticas (sin acceso a datos, para poder testearla). */
export function HostStatsView({ result, selection, currentMonth }: HostStatsViewProps) {
  if (result.status === "no-houses") {
    return (
      <p className="rounded-md border border-stone-200 bg-white p-6 text-stone-700">
        Aún no has publicado casas. Cuando publiques una y reciba reservas, aquí verás sus
        estadísticas.{" "}
        <Link href={NEW_HOUSE_PATH} className="font-medium text-emerald-800 underline">
          Publicar una casa
        </Link>
        .
      </p>
    );
  }

  const monthLabel = formatMonthLong(selection.month);

  return (
    <div className="flex flex-col gap-8">
      <MonthSelector month={selection.month} currentMonth={currentMonth} />

      {selection.invalid ? (
        <p
          role="status"
          className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
        >
          El mes indicado no es válido. Se muestran las estadísticas de {monthLabel}.
        </p>
      ) : null}

      {result.status === "error" ? (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-4 text-red-800">
          No hemos podido cargar las estadísticas de tus casas. Recarga la página o inténtalo de
          nuevo en unos minutos.
        </p>
      ) : (
        <StatsContent stats={result.stats} monthLabel={monthLabel} />
      )}
    </div>
  );
}

const SECTION_TITLE = "text-2xl font-semibold text-stone-900";

function StatsContent({ stats, monthLabel }: Readonly<{ stats: HostStatsData; monthLabel: string }>) {
  return (
    <>
      <section aria-labelledby="stats-summary-title" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="stats-summary-title" className={SECTION_TITLE}>
            {monthLabel}
          </h2>
          <p className="text-sm text-stone-600">
            Todas tus casas. Las reservas canceladas no cuentan para reservas, noches ni ingresos.
          </p>
        </div>
        <SummaryCards stats={stats} />
      </section>

      <section aria-labelledby="stats-houses-title" className="flex flex-col gap-4">
        <h2 id="stats-houses-title" className={SECTION_TITLE}>
          Por casa
        </h2>
        <HouseStatsTable stats={stats} monthLabel={monthLabel} />
      </section>

      <section aria-labelledby="stats-series-title" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="stats-series-title" className={SECTION_TITLE}>
            Últimos {SERIES_MONTHS} meses
          </h2>
          <p className="text-sm text-stone-600">
            Todas tus casas, solo reservas confirmadas. El mes elegido aparece resaltado.
          </p>
        </div>
        <SeriesCharts stats={stats} />
      </section>
    </>
  );
}

function SummaryCard({
  label,
  value,
  detail,
}: Readonly<{ label: string; value: string; detail: ReactNode }>) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-stone-200 bg-white p-4">
      <dt className="text-sm font-medium text-stone-600">{label}</dt>
      <dd className="text-2xl font-bold text-stone-900">{value}</dd>
      <dd className="text-sm text-stone-600">{detail}</dd>
    </div>
  );
}

function SummaryCards({ stats }: Readonly<{ stats: HostStatsData }>) {
  const { total, rating } = stats;
  const average = formatAverage(rating.average);
  return (
    <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <SummaryCard
        label="Reservas confirmadas"
        value={formatCount(total.confirmedBookings)}
        detail="Con alguna noche en el mes."
      />
      <SummaryCard
        label="Noches ocupadas"
        value={formatCount(total.nights)}
        detail={`Ocupación: ${formatPercent(total.occupancy)} de ${formatCount(total.capacityNights)} noches disponibles.`}
      />
      <SummaryCard
        label="Ingresos"
        value={formatEuroCents(total.revenueCents)}
        detail="Parte de cada reserva que corresponde a sus noches del mes."
      />
      <SummaryCard
        label="Tasa de cancelación"
        value={formatPercent(total.cancellation.rate)}
        detail={cancellationDetail(total.cancellation)}
      />
      <SummaryCard
        label="Valoración media"
        value={average === null ? NO_VALUE : `${average} de 5`}
        detail={
          rating.count === 0
            ? "Aún no hay valoraciones."
            : `${formatCount(rating.count)} ${rating.count === 1 ? "valoración" : "valoraciones"} en total (todo el histórico).`
        }
      />
    </dl>
  );
}

/** "2 canceladas de 5 reservas. Inquilinos: 1 · Tú: 1." (o «Sin reservas en el mes.»). */
export function cancellationDetail(cancellation: CancellationStats): string {
  if (cancellation.total === 0) {
    return "Sin reservas en el mes.";
  }
  const parts = [
    `Inquilinos: ${formatCount(cancellation.byGuest)}`,
    `Tú: ${formatCount(cancellation.byHost)}`,
  ];
  if (cancellation.byUnknown > 0) {
    parts.push(`Sin identificar: ${formatCount(cancellation.byUnknown)}`);
  }
  return `${formatCount(cancellation.cancelled)} ${
    cancellation.cancelled === 1 ? "cancelada" : "canceladas"
  } de ${formatCount(cancellation.total)} ${cancellation.total === 1 ? "reserva" : "reservas"}. ${parts.join(" · ")}.`;
}

const CELL = "px-3 py-2 text-right tabular-nums";
const HEADER_CELL = "px-3 py-2 text-right font-medium";

function MetricCells({ metrics }: Readonly<{ metrics: MonthMetrics }>) {
  const { cancellation } = metrics;
  return (
    <>
      <td className={CELL}>{formatCount(metrics.confirmedBookings)}</td>
      <td className={CELL}>{formatCount(metrics.nights)}</td>
      <td className={CELL}>{formatPercent(metrics.occupancy)}</td>
      <td className={CELL}>{formatEuroCents(metrics.revenueCents)}</td>
      <td className={CELL}>
        {formatPercent(cancellation.rate)}
        {cancellation.total === 0 ? null : (
          <span className="block text-xs text-stone-600">
            {formatCount(cancellation.cancelled)} de {formatCount(cancellation.total)} · Inq.{" "}
            {formatCount(cancellation.byGuest)} · Tú {formatCount(cancellation.byHost)}
            {cancellation.byUnknown > 0
              ? ` · Sin identificar ${formatCount(cancellation.byUnknown)}`
              : null}
          </span>
        )}
      </td>
    </>
  );
}

function RatingCell({ average, count }: Readonly<{ average: number | null; count: number }>) {
  const formatted = formatAverage(average);
  return (
    <td className={CELL}>
      {formatted === null ? (
        NO_VALUE
      ) : (
        <>
          {formatted}
          <span className="block text-xs text-stone-600">
            {formatCount(count)} {count === 1 ? "valoración" : "valoraciones"}
          </span>
        </>
      )}
    </td>
  );
}

function HouseStatsTable({ stats, monthLabel }: Readonly<{ stats: HostStatsData; monthLabel: string }>) {
  return (
    <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white">
      <table className="w-full min-w-[44rem] text-sm text-stone-800">
        <caption className="sr-only">Estadísticas de cada casa en {monthLabel}</caption>
        <thead className="border-b border-stone-200 bg-stone-50 text-stone-700">
          <tr>
            <th scope="col" className="px-3 py-2 text-left font-medium">
              Casa
            </th>
            <th scope="col" className={HEADER_CELL}>
              Reservas confirmadas
            </th>
            <th scope="col" className={HEADER_CELL}>
              Noches ocupadas
            </th>
            <th scope="col" className={HEADER_CELL}>
              Ocupación
            </th>
            <th scope="col" className={HEADER_CELL}>
              Ingresos
            </th>
            <th scope="col" className={HEADER_CELL}>
              Cancelación
            </th>
            <th scope="col" className={HEADER_CELL}>
              Valoración media
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100">
          {stats.houses.map(({ house, metrics, rating }) => (
            <tr key={house.id}>
              <th scope="row" className="px-3 py-2 text-left font-medium text-stone-900">
                {house.title}
              </th>
              <MetricCells metrics={metrics} />
              <RatingCell average={rating.average} count={rating.count} />
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t border-stone-300 bg-stone-50 font-semibold">
          <tr>
            <th scope="row" className="px-3 py-2 text-left">
              Todas tus casas
            </th>
            <MetricCells metrics={stats.total} />
            <RatingCell average={stats.rating.average} count={stats.rating.count} />
          </tr>
        </tfoot>
      </table>
      <p className="border-t border-stone-100 px-3 py-2 text-xs text-stone-600">
        Cancelación: canceladas sobre todas las reservas con alguna noche en el mes, y quién las
        canceló («Inq.»: el inquilino; «Tú»: tú). La valoración media es de todo el histórico.
      </p>
    </div>
  );
}

const SERIES_TABLE_TITLE = `Datos de los últimos ${SERIES_MONTHS} meses`;

function SeriesCharts({ stats }: Readonly<{ stats: HostStatsData }>) {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <BarChart
          id="stats-revenue-chart"
          title="Ingresos por mes"
          points={stats.series.map((point) => ({ month: point.month, value: point.revenueCents }))}
          formatValue={formatEuroCents}
          selectedMonth={stats.month}
          dataTableTitle={SERIES_TABLE_TITLE}
        />
        <BarChart
          id="stats-nights-chart"
          title="Noches ocupadas por mes"
          points={stats.series.map((point) => ({ month: point.month, value: point.nights }))}
          formatValue={(nights) => `${formatCount(nights)} ${nights === 1 ? "noche" : "noches"}`}
          selectedMonth={stats.month}
          dataTableTitle={SERIES_TABLE_TITLE}
        />
      </div>

      <details className="rounded-lg border border-stone-200 bg-white p-4">
        <summary className="cursor-pointer font-medium text-emerald-800">
          Ver los datos de las gráficas en una tabla
        </summary>
        <table className="mt-3 w-full text-sm text-stone-800">
          <caption className="mb-2 text-left font-medium text-stone-900">{SERIES_TABLE_TITLE}</caption>
          <thead className="border-b border-stone-200 text-stone-700">
            <tr>
              <th scope="col" className="px-3 py-2 text-left font-medium">
                Mes
              </th>
              <th scope="col" className={HEADER_CELL}>
                Noches ocupadas
              </th>
              <th scope="col" className={HEADER_CELL}>
                Ingresos
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {stats.series.map((point) => (
              <tr key={point.month} className={point.month === stats.month ? "font-semibold" : undefined}>
                <th scope="row" className="px-3 py-2 text-left font-normal">
                  {formatMonthLong(point.month)}
                </th>
                <td className={CELL}>{formatCount(point.nights)}</td>
                <td className={CELL}>{formatEuroCents(point.revenueCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
