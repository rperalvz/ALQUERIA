import { describeBin, type PriceHistogram } from "@/lib/catalog/price-histogram";

type PriceHistogramTableProps = Readonly<{
  histogram: PriceHistogram;
}>;

/**
 * Alternativa textual del histograma de precios (mismo patrón `<details>` con
 * tabla que las gráficas de estadísticas): casas por tramo de precio.
 */
export function PriceHistogramTable({ histogram }: PriceHistogramTableProps) {
  return (
    <details className="rounded-md border border-stone-200 bg-stone-50 p-2 text-sm">
      <summary className="cursor-pointer font-medium text-emerald-800">
        Ver el histograma de precios en una tabla
      </summary>
      <table className="mt-2 w-full text-stone-800">
        <caption className="mb-1 text-left font-medium text-stone-900">
          Casas por tramo de precio por noche
        </caption>
        <thead className="border-b border-stone-200 text-stone-700">
          <tr>
            <th scope="col" className="px-2 py-1 text-left font-medium">
              Tramo
            </th>
            <th scope="col" className="px-2 py-1 text-right font-medium">
              Casas
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100">
          {histogram.bins.map((bin) => (
            <tr key={bin.from}>
              <th scope="row" className="px-2 py-1 text-left font-normal">
                {describeBin(bin)}
              </th>
              <td className="px-2 py-1 text-right">{bin.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
