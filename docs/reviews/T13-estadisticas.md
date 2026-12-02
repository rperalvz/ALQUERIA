# T13 — Estadísticas

## Iteración 1 — PASS

VEREDICTO: PASS
Tarea: T13 — Estadísticas
Checks: lint ✔ typecheck ✔ test ✔ (814/814, 58 archivos) build ✔ (sin avisos; `/anfitrion/estadisticas` sale como Partial Prerender) test:db ✔ (340 comprobaciones)
Directrices: D-01 ✔ D-02 ✔ D-03 ✔ D-04 ✔ D-05 ✔ D-06 ✔ D-07 ✔ D-08 ✔
Reglas verificadas: §6 «Panel del anfitrión» ✔ · §6 «las canceladas no cuentan» ✔ · §6 «Por casa (público)» sin cambios ✔ · §2 rol host ✔ · R-01 `[)` aplicado a los meses ✔ · P-01 (no lee perfiles) ✔
Criterios: 1 ✔ 2 ✔ 3 ✔ 4 ✔ 5 ✔ 6 ✔

### Cómo lo he comprobado

**Checks.** He ejecutado los 5 scripts sobre el árbol de trabajo. Todos han terminado con código 0 y lint ha pasado con `--max-warnings=0`.

**Diff.** Solo cambia `src/app/anfitrion/page.tsx` (añade el enlace «Ver estadísticas») y hay archivos nuevos en `src/lib/stats/`, `src/components/host-stats/` y `src/app/anfitrion/estadisticas/`. No cambian `supabase/`, `package.json` ni `package-lock.json`, así que no hay migraciones ni dependencias nuevas. `src/lib/reviews/stats.ts` (el «Por casa» de T07) tampoco cambia.

**Búsqueda de infracciones** en todos los archivos nuevos y en el modificado: ningún `"use client"`, `console.`, `any`, `@ts-ignore`/`@ts-expect-error`, `eslint-disable` ni `service_role`. El cliente es `createServerClient` con la clave anon, así que la RLS se aplica.

**Aritmética de fechas y céntimos.** Es la parte central y la he revisado a mano:
- Los meses son `[día 1, día 1 del mes siguiente)`.
- `overlapNights` da `max(0, daysBetween(max(entrada, inicio), min(salida, fin)))`. `daysBetween` calcula en UTC, así que el cambio de hora no influye.
- El primer índice de noche dentro del mes es `max(0, daysBetween(entrada, inicio del mes))`.
- Los céntimos de un tramo son `floor(T·b/N) − floor(T·a/N)` con BigInt. La suma es telescópica y da exactamente T.
- He comprobado a mano las cifras esperadas de los tests (p. ej. 60 066 = 30 000 + floor(100·2/3) + 70 000·3/7, y 34 286 = floor(100 001·12/35)).

**Oráculo independiente.** Lo he ejecutado sobre una copia en el scratchpad y ha pasado.
- 4 000 estancias aleatorias de 1 a 90 noches, con entradas entre nov-2025 y abr-2028 (cruces de año y febrero bisiesto de 2028 incluidos) e importes de hasta ~10¹² céntimos.
- Se comparan con un recuento noche a noche en 50 meses. Las noches de cada mes coinciden con la enumeración y los ingresos de cada mes con la fórmula.
- Cada mes recibe entre floor(T/N)·n y floor(T/N)·n + n céntimos.
- La suma de todos los meses da exactamente `total_price` y el total de noches.
- Con 300 reservas aleatorias (con canceladas), `computeMonthMetrics` y `computeMonthlySeries` dan las mismas noches e ingresos en 14 meses.

**Mutaciones.** 31 mutaciones sobre copias en el scratchpad, todas detectadas por algún test (el proyecto no se ha tocado):
- Agregación y reparto:
  - las canceladas cuentan en noches e ingresos;
  - la serie no filtra las canceladas;
  - solape inclusivo (+1);
  - una reserva que solo toca el mes entra en la tasa;
  - redondeo independiente por tramo;
  - redondeo hacia arriba del acumulado;
  - `fromNight` = 0;
  - quitar la comprobación `toNight > N`;
  - un `cancelled_by` desconocido cuenta como inquilino;
  - un `cancelled_by` nulo cuenta como inquilino;
  - capacidad fija de 30 días;
  - capacidad de cada casa = número de casas;
  - `ratio` con denominador ≥ 0;
  - quitar el filtro de reservas ajenas en `computeHostStats`;
  - quitar el filtro de valoraciones ajenas en `computeHostStats`.
- Meses:
  - `currentMonthMadrid` en UTC;
  - `trunc` en lugar de `floor` en `addMonths`;
  - ventana de 12 meses desplazada en uno.
- Parámetro `?mes=`:
  - sin límite de años;
  - sin aviso de mes no válido;
  - un parámetro repetido se acepta.
- Consultas:
  - sin `.in("house_id")`;
  - sin rechazo de filas ajenas;
  - `isComplete` siempre `true`;
  - `.lte` en lugar de `.lt` en la ventana;
  - `eq("host_id")` con un id equivocado.
- Formato y vista:
  - euros sin dividir entre 100;
  - zona horaria distinta de UTC en el nombre del mes;
  - aviso de mes no válido oculto;
  - «Sin identificar» oculto;
  - barra mínima con valor 0.

**Criterio 3.**
- La página va dentro de `PanelShell role="host"` (RoleGate en el servidor).
- `userId` viene de la sesión del servidor.
- Las consultas usan `houses.eq("host_id", userId)` y luego `bookings`/`reviews` con `.in("house_id", casas propias)`.
- `parseStats*Rows` convierte cualquier fila ajena en error, y `computeHostStats` vuelve a filtrar por casas propias.
- La RLS de `bookings` («el guest ve sus reservas y el host las de sus casas») ya está probada en `supabase/tests/50_host_panel.sql` («host1 ve solo las 4 reservas de sus casas…»), que pasa en `test:db`.

**Criterio 4.**
- `monthParamSchema` (zod) exige una regex `AAAA-MM` con mes 01–12 y año 2000–2100.
- Un valor no válido o repetido muestra el mes actual de Madrid con `invalid: true` y un aviso `role="status"`. Un valor vacío o ausente muestra el mes actual sin aviso.
- Funciona sin JavaScript: todo son Server Components, el formulario es GET y los enlaces anterior/siguiente/actual son `<a>`. El test comprueba que no hay `<script>`.
- Las gráficas son `<figure>` con `role="img"`, `aria-labelledby`/`aria-describedby` (rango y máximo) y una tabla alternativa de 12 filas dentro de `<details>`.
- Formato `Intl` es-ES: euros, porcentajes, enteros y nombres de meses en UTC.

**Criterio 2.** Hay tests de cada caso límite pedido:
- último día del mes: `aggregate.test.ts:164` y `allocation.test.ts:94`;
- termina el día 1, también para la tasa: `aggregate.test.ts:178` y `allocation.test.ts:100`;
- cruce de año: `aggregate.test.ts:189`;
- febrero bisiesto: `aggregate.test.ts:203` y `allocation.test.ts:112`;
- cancelada que cruza meses: `aggregate.test.ts:151`;
- `cancelled_by` nulo o desconocido: `aggregate.test.ts:134` y `:58`;
- mes sin datos: `aggregate.test.ts:70`;
- la suma de los meses da `total_price`: `allocation.test.ts:58`, `:122` y `:135`, y `aggregate.test.ts:212` y `:314`.

**MCP de Supabase:** no estaba disponible en esta sesión. No he consultado producción.

### Observaciones (no bloquean el veredicto)

1. `src/components/host-stats/month-selector.tsx:60-61`: según el estándar HTML, `pattern` y `placeholder` no se pueden especificar en `<input type="month">`; un validador lo marcaría. Solo hacen efecto en los navegadores que muestran un campo de texto en su lugar, y el servidor valida siempre. Se podría revisar en T16.
2. `src/lib/stats/aggregate.ts:128`: la capacidad cuenta todos los días del mes para cada casa, aunque se publicara a mitad de mes. Es una decisión de diseño razonable; podría documentarse en PROGRESS.
3. `src/lib/stats/queries.ts:91`: `isComplete` acepta `count === null` como completo. Con `count: "exact"`, PostgREST siempre devuelve el recuento, así que es solo una holgura defensiva. La consulta de casas no comprueba el recorte de 1000 filas (poco realista en este proyecto).
4. `src/components/host-stats/host-stats.tsx:242` y `:262`: los recuentos del desglose de cancelación y de valoraciones salen sin `formatCount`. Es irrelevante en la práctica, porque es-ES no agrupa los números de 4 cifras.
