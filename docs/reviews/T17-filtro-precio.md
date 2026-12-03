# T17 — Filtro de precio con rango e histograma

## Iteración 1 — PASS
VEREDICTO: PASS
Tarea: T17 — (Opcional) Filtro de precio con rango e histograma

Checks (ejecutados por Testing): lint ✔ (--max-warnings=0) typecheck ✔ test ✔ (74 ficheros, 1066 tests) build ✔
Reglas verificadas: D-01 ✔ D-02 ✔ D-03 ✔ D-04 ✔ D-05 ✔ D-06 ✔ D-07 ✔ D-08 ✔

No hay fallos pendientes. No hice mutaciones porque la tarea no toca SQL. No probé los tiradores en un navegador real. La lógica de sincronización está en funciones puras con tests, pero el comportamiento de arrastre y el CSS de `.price-thumb` no los he visto funcionando.

**Criterios de aceptación**
- **Rango en la URL:** `min_price` y `max_price` se parsean en `src/lib/catalog/filters.ts`.
  - Cada límite se valida por separado, y el 0 en el mínimo equivale a "sin mínimo".
  - Si min > max se ignoran ambos con un aviso, y min = max es válido.
  - Un valor inválido solo genera un aviso y nunca lanza.
  - Los límites llegan a la consulta mediante `buildHouseConditions`, como `gte` y `lte` sobre `price_per_night`. Los tests de `conditions.test.ts` y `queries.test.ts` lo comprueban.
  - Los campos del formulario muestran los valores de la URL, comprobado con `renderToStaticMarkup` en `src/components/catalog/filter-form.test.tsx`.
- **Histograma:** `buildPriceHistogram` en `src/lib/catalog/price-histogram.ts` es pura. Los tests cubren los casos vacío, un solo precio, todos iguales, precio 0 y decimales. También cubren el máximo exacto en el último tramo, que no haya NaN y que los tramos sean contiguos.
  - Revisé a mano los bordes. Todos los precios iguales dan un tramo `[p, p+step)`, un solo precio 100 da `[100,120)`, y 0 da `[0,1)`.
  - Con 62, 90, 150 y 218 la escala es 60–220 en 8 tramos.
  - No hay riesgo de que el índice quede fuera de rango.
- **Consulta del histograma:** `fetchCatalog` devuelve `priceSamples`.
  - Sin filtro de precio usa los precios del propio catálogo.
  - Con filtro de precio hace una consulta `id, price_per_night` con `ignorePrice: true` y descarta las casas no disponibles con el mismo resultado del RPC. El RPC se llama una vez.
  - Si falla el RPC o la consulta de casas devuelve `error`. Si solo falla la consulta de precios, o llega un formato inesperado, `priceSamples` es `null` y el catálogo se muestra con el aviso "No hemos podido cargar el histograma…".
  - Los tests de `queries.test.ts` cubren todas estas ramas, incluido que un fallo del RPC con precios correctos da `error`.
- **Sin JavaScript:** el servidor renderiza los dos campos numéricos (`name="min_price"` y `name="max_price"`) y el histograma dentro de `<form method="get" action="/">`. El test confirma que no hay `type="range"` en el HTML del servidor.
- **Con JavaScript:** los `<input type="range">` solo se montan tras hidratar, con `useSyncExternalStore` en `src/components/catalog/price-range-filter.tsx`.
  - Se sincronizan con los campos en ambos sentidos.
  - Un tirador en el extremo vacía su campo.
  - Los tiradores no se cruzan (`constrainThumb`). Los pasos del deslizador dividen exactamente la escala.
  - La `key` remonta el componente cuando cambia el rango de la URL.
- **Parámetros inválidos:** devuelven avisos y no rompen la página. Los tests cubren `-1`, `abc`, `1.234`, `100001`, `Infinity`, `1,2,3`, parámetros repetidos, min > max y ambos inválidos.

**Requisitos extra**
- No hay dependencias nuevas: `package.json` y `package-lock.json` no cambian.
- No hay migración: `supabase/` no cambia.
- En `docs/` solo cambia `docs/PROGRESS.md`, una línea que pone T17 en curso (obra del Orquestador).
- El resto de filtros mantiene su comportamiento. Los tests antiguos siguen en verde y el test de `buildHouseConditions` con todos los filtros se actualizó a 7 condiciones.
- `FilterForm` tiene ahora un test de HTML, como pedía la nota "Para T17" de PROGRESS.
- Accesibilidad:
  - Las etiquetas de los campos están asociadas con `for`.
  - Los deslizadores llevan `aria-label` y `aria-valuetext` con "€", con el texto "Sin mínimo/Sin máximo" en los extremos.
  - Las barras van `aria-hidden` con `title`.
  - Hay una alternativa textual en `<details>` con una tabla con `<caption>` y `scope`.
  - Los textos del histograma vacío y del error son comprensibles.
- No se muestra nunca un catálogo o histograma sin filtrar por disponibilidad como si estuviera filtrado.
- Un grep no encuentra `console.*`, `any`, `@ts-ignore` ni `eslint-disable` en el código nuevo, y no se importa la `service_role`.
- `"use client"` está solo en `PriceRangeFilter`. La tabla alternativa se pasa como `children` renderizado en el servidor.

**Observaciones menores (no bloquean)**
- Si la URL trae un mínimo por encima de la escala del histograma, el `aria-valuetext` del tirador muestra el valor acotado a la escala, no el del campo. Es un caso extremo sin efecto en el filtrado.
- La lógica de los tiradores se prueba solo con las funciones puras de `src/lib/catalog/price-range.ts`, sin test de componente en jsdom.
