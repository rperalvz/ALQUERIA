type NoPhotoProps = Readonly<{
  /**
   * Texto alternativo (p. ej. «Casa del Olivo: sin fotos»). Sin él, la imagen
   * es decorativa y se oculta a los lectores de pantalla.
   */
  label?: string | undefined;
  className?: string | undefined;
}>;

/**
 * Imagen genérica para las casas sin fotos: una casita de campo entre colinas,
 * en la paleta de la aplicación (esmeralda y piedra). SVG en línea, sin
 * dependencias ni peticiones. Rellena su contenedor y se recorta
 * (`slice`) para servir igual en el 4:3 de la tarjeta y el 16:9 de la galería;
 * por eso la casa se dibuja en el centro, dentro de la franja visible en 16:9.
 */
export function NoPhoto({ label, className = "h-full w-full" }: NoPhotoProps) {
  const accessibility =
    label === undefined
      ? ({ "aria-hidden": true } as const)
      : ({ role: "img", "aria-label": label } as const);

  return (
    <svg
      viewBox="0 0 160 120"
      preserveAspectRatio="xMidYMid slice"
      xmlns="http://www.w3.org/2000/svg"
      focusable="false"
      className={className}
      {...accessibility}
    >
      <rect width="160" height="120" className="fill-emerald-50" />
      <circle cx="124" cy="34" r="9" className="fill-amber-200" />
      <path d="M0 88 Q40 62 80 80 T160 72 V120 H0 Z" className="fill-emerald-100" />
      <path d="M0 100 Q50 82 100 96 T160 92 V120 H0 Z" className="fill-emerald-200" />
      {/* Casa */}
      <rect x="58" y="58" width="44" height="34" rx="1.5" className="fill-stone-100" />
      <path d="M52 60 L80 38 L108 60 Z" className="fill-emerald-700" />
      <rect x="95" y="42" width="6" height="12" className="fill-emerald-800" />
      <rect x="75" y="70" width="10" height="22" rx="1" className="fill-emerald-800" />
      <rect x="63" y="66" width="8" height="8" rx="1" className="fill-amber-200" />
      <rect x="89" y="66" width="8" height="8" rx="1" className="fill-amber-200" />
      {/* Árbol */}
      <rect x="121" y="82" width="3" height="12" className="fill-stone-300" />
      <circle cx="122.5" cy="76" r="9" className="fill-emerald-700" />
    </svg>
  );
}
