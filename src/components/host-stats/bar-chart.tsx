import { indexOfMax, scaleBars } from "@/lib/stats/chart";
import { formatMonthLong, formatMonthShort } from "@/lib/stats/format";

export type BarChartPoint = Readonly<{ month: string; value: number }>;

type BarChartProps = Readonly<{
  /** Prefijo único para los ids de la gráfica. */
  id: string;
  title: string;
  points: readonly BarChartPoint[];
  formatValue: (value: number) => string;
  /** Mes destacado (el seleccionado). */
  selectedMonth: string;
  /** Título de la tabla con los mismos datos (alternativa en texto). */
  dataTableTitle: string;
}>;

/**
 * Gráfica de barras de una serie mensual, hecha con HTML y CSS en el servidor
 * (sin JavaScript ni dependencias). El texto no se escala con la gráfica, así
 * que se lee igual en móvil.
 *
 * Accesibilidad: el área de barras es una imagen (`role="img"`) con nombre y
 * descripción (rango de meses y máximo); los valores de cada mes están en una
 * tabla aparte (`dataTableTitle`). Las barras llevan además `title` con su
 * valor para verlo al pasar el ratón.
 */
export function BarChart({
  id,
  title,
  points,
  formatValue,
  selectedMonth,
  dataTableTitle,
}: BarChartProps) {
  const values = points.map((point) => point.value);
  const heights = scaleBars(values, 100);
  const maxIndex = indexOfMax(values);
  const maxPoint = maxIndex === null ? undefined : points[maxIndex];
  const first = points[0];
  const last = points[points.length - 1];

  const range =
    first === undefined || last === undefined
      ? ""
      : `de ${formatMonthLong(first.month)} a ${formatMonthLong(last.month)}`;
  const maxText =
    maxPoint === undefined
      ? "Sin datos en estos meses."
      : `Máximo: ${formatValue(maxPoint.value)} en ${formatMonthLong(maxPoint.month)}.`;
  const descriptionId = `${id}-description`;

  return (
    <figure className="flex flex-col gap-3 rounded-lg border border-stone-200 bg-white p-4">
      <figcaption className="flex flex-col gap-0.5">
        <span id={`${id}-title`} className="font-semibold text-stone-900">
          {title}
        </span>
        <span id={descriptionId} className="text-sm text-stone-600">
          Barras {range}. {maxText}{" "}
          <span className="sr-only">Los valores de cada mes están en la tabla «{dataTableTitle}».</span>
        </span>
      </figcaption>

      <div
        role="img"
        aria-labelledby={`${id}-title`}
        aria-describedby={descriptionId}
        className="flex flex-col gap-1"
      >
        <div className="flex h-40 items-end gap-1 border-b border-stone-300">
          {points.map((point, index) => (
            <div key={point.month} className="flex h-full flex-1 items-end">
              <div
                title={`${formatMonthLong(point.month)}: ${formatValue(point.value)}`}
                className={`w-full rounded-t ${
                  point.month === selectedMonth ? "bg-emerald-800" : "bg-emerald-500"
                }`}
                style={{ height: `${heights[index] ?? 0}%` }}
              />
            </div>
          ))}
        </div>
        <div className="flex gap-1">
          {points.map((point, index) => (
            <div
              key={point.month}
              className={`flex-1 text-center text-[10px] leading-tight sm:text-xs ${
                point.month === selectedMonth ? "font-semibold text-stone-900" : "text-stone-600"
              }`}
            >
              {formatMonthShort(point.month)}
              {index === 0 || point.month.endsWith("-01") ? (
                <span className="block">{point.month.slice(0, 4)}</span>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    </figure>
  );
}
