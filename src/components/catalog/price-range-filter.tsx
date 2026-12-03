"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";

import { formatPrice } from "@/lib/catalog/houses";
import { MAX_PRICE_FILTER } from "@/lib/catalog/filters";
import {
  describeBin,
  isBinSelected,
  type PriceHistogram,
} from "@/lib/catalog/price-histogram";
import {
  constrainThumb,
  parsePriceText,
  percentOfScale,
  sliderStep,
  thumbToFieldText,
  thumbValues,
  thumbValueText,
} from "@/lib/catalog/price-range";

type PriceRangeFilterProps = Readonly<{
  /** Histograma de precios reales; `null` si no hay casas con las que calcularlo. */
  histogram: PriceHistogram | null;
  /** `true` si no se pudo leer la base de la que sale el histograma. */
  histogramError: boolean;
  /** Valores iniciales (de la URL); `null` = sin límite. */
  defaultMin: number | null;
  defaultMax: number | null;
  inputClassName: string;
  labelClassName: string;
  /** Alternativa textual del histograma (la renderiza el servidor). */
  children?: ReactNode;
}>;

const subscribeNever = () => () => undefined;

/**
 * Filtro de precio: dos campos numéricos (`min_price`, `max_price`) + mini
 * histograma + deslizador de dos tiradores.
 *
 * Hidratación progresiva: lo que renderiza el servidor (campos numéricos con los
 * valores de la URL e histograma) funciona sin JavaScript dentro del formulario
 * GET. Los tiradores solo se montan en el cliente, sincronizados con los campos:
 *   - un campo vacío significa «sin límite» y su tirador queda en el extremo;
 *   - al llevar un tirador al extremo, el campo se vacía (no se envía ese límite);
 *   - los tiradores no se cruzan (el mínimo nunca supera al máximo).
 * Las barras dentro del rango elegido se resaltan.
 */
export function PriceRangeFilter({
  histogram,
  histogramError,
  defaultMin,
  defaultMax,
  inputClassName,
  labelClassName,
  children,
}: PriceRangeFilterProps) {
  const [minText, setMinText] = useState(defaultMin === null ? "" : String(defaultMin));
  const [maxText, setMaxText] = useState(defaultMax === null ? "" : String(defaultMax));
  // `false` en el servidor y en la hidratación; `true` ya en el cliente.
  const interactive = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );

  return (
    <div className="flex flex-col gap-3 lg:max-w-xl">
      {histogram !== null ? (
        <>
          <HistogramView
            histogram={histogram}
            minText={minText}
            maxText={maxText}
            interactive={interactive}
            onMinChange={setMinText}
            onMaxChange={setMaxText}
          />
          {children}
        </>
      ) : histogramError ? (
        <p role="status" className="text-sm text-amber-900">
          No hemos podido cargar el histograma de precios; puedes indicar el rango en los campos.
        </p>
      ) : (
        <p className="text-sm text-stone-600">
          No hay casas con estos filtros para mostrar el histograma de precios.
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="filter-min-price" className={labelClassName}>
            Precio mínimo por noche (€)
          </label>
          <input
            id="filter-min-price"
            name="min_price"
            type="number"
            inputMode="decimal"
            min={0}
            max={MAX_PRICE_FILTER}
            step="0.01"
            value={minText}
            onChange={(event) => setMinText(event.target.value)}
            className={inputClassName}
          />
        </div>
        <div>
          <label htmlFor="filter-max-price" className={labelClassName}>
            Precio máximo por noche (€)
          </label>
          <input
            id="filter-max-price"
            name="max_price"
            type="number"
            inputMode="decimal"
            min={0.01}
            max={MAX_PRICE_FILTER}
            step="0.01"
            value={maxText}
            onChange={(event) => setMaxText(event.target.value)}
            className={inputClassName}
          />
        </div>
      </div>
    </div>
  );
}

type HistogramViewProps = Readonly<{
  histogram: PriceHistogram;
  minText: string;
  maxText: string;
  interactive: boolean;
  onMinChange: (text: string) => void;
  onMaxChange: (text: string) => void;
}>;

function HistogramView({
  histogram,
  minText,
  maxText,
  interactive,
  onMinChange,
  onMaxChange,
}: HistogramViewProps) {
  const { min: scaleMin, max: scaleMax } = histogram;
  const thumbs = thumbValues(minText, maxText, scaleMin, scaleMax);
  const selectedMin = parsePriceText(minText);
  const selectedMax = parsePriceText(maxText);
  const step = sliderStep(histogram.step);
  const left = percentOfScale(thumbs.min, scaleMin, scaleMax);
  const right = percentOfScale(thumbs.max, scaleMin, scaleMax);
  // Si los dos tiradores están en la mitad alta, el mínimo debe quedar encima
  // para poder arrastrarlo hacia la izquierda.
  const minOnTop = thumbs.min >= (scaleMin + scaleMax) / 2;

  return (
    <div className="px-2.5">
      <div aria-hidden="true" className="flex h-16 items-end gap-0.5">
        {histogram.bins.map((bin, index) => {
          const selected = isBinSelected(
            bin,
            index === histogram.bins.length - 1,
            selectedMin,
            selectedMax,
          );
          const height = bin.count === 0 ? "2px" : `${(bin.count / histogram.maxCount) * 100}%`;
          return (
            <div
              key={bin.from}
              title={`${describeBin(bin)}: ${bin.count} ${bin.count === 1 ? "casa" : "casas"}`}
              style={{ height }}
              className={`min-w-0 flex-1 rounded-t-sm ${selected ? "bg-emerald-600" : "bg-stone-300"}`}
            />
          );
        })}
      </div>

      {interactive ? (
        <div className="relative h-6">
          <div className="absolute inset-x-0 top-[0.6875rem] h-0.5 bg-stone-300" />
          <div
            className="absolute top-[0.6875rem] h-0.5 bg-emerald-700"
            style={{ left: `${left}%`, width: `${Math.max(right - left, 0)}%` }}
          />
          <input
            type="range"
            aria-label="Precio mínimo por noche (deslizador)"
            aria-valuetext={thumbValueText("min", thumbs.min, scaleMin, scaleMax, selectedMin)}
            min={scaleMin}
            max={scaleMax}
            step={step}
            value={thumbs.min}
            onChange={(event) =>
              onMinChange(
                thumbToFieldText(
                  "min",
                  constrainThumb("min", Number(event.target.value), thumbs),
                  scaleMin,
                  scaleMax,
                ),
              )
            }
            className="price-thumb"
            style={{ zIndex: minOnTop ? 2 : 1 }}
          />
          <input
            type="range"
            aria-label="Precio máximo por noche (deslizador)"
            aria-valuetext={thumbValueText("max", thumbs.max, scaleMin, scaleMax, selectedMax)}
            min={scaleMin}
            max={scaleMax}
            step={step}
            value={thumbs.max}
            onChange={(event) =>
              onMaxChange(
                thumbToFieldText(
                  "max",
                  constrainThumb("max", Number(event.target.value), thumbs),
                  scaleMin,
                  scaleMax,
                ),
              )
            }
            className="price-thumb"
            style={{ zIndex: minOnTop ? 1 : 2 }}
          />
        </div>
      ) : null}

      <div aria-hidden="true" className="mt-1 flex justify-between text-xs text-stone-600">
        <span>{formatPrice(scaleMin)}</span>
        <span>{formatPrice(scaleMax)}</span>
      </div>
    </div>
  );
}
