# T07 — Ficha de casa

## Iteración 1 — PASS

VEREDICTO: PASS
Tarea: T07 — Ficha de casa (iteración 1)
Checks: lint ✔ (--max-warnings=0) typecheck ✔ test ✔ (306/306, 21 archivos) build ✔ (sin warnings; `/casas/[id]` aparece como ruta con Partial Prerender)
Reglas/criterios verificados: SPEC §2 (visitante ve fichas y valoraciones) ✔ · §3 (columnas de houses/house_photos/reviews coinciden con producción vía MCP) ✔ · §6 por casa (media, nº, distribución 1★–5★) ✔ · V-03 (comentario de 0 caracteres sin `<p>` vacío) ✔ · P-01 (nombres solo desde la vista `profile_names` con `.in("id", ids)`; ninguna consulta toca `profiles` ni `bookings`) ✔ · D-01 ✔ · D-02 ✔ (grep sin `any`, `@ts-ignore`, `@ts-expect-error`) · D-03 en espíritu ✔ (id validado con `z.guid()` antes de cualquier consulta; filas de houses, reviews y profile_names validadas con zod) · D-04 ✔ (sin `service_role`, sin secretos, sin `process.env` directo) · D-05 ✔ (sin migración; en producción houses, house_photos y reviews tienen RLS con lectura pública `anon`) · D-06 ✔ (todo son Server Components, ningún `"use client"`) · D-07 ✔ (casa inexistente → `notFound()`; fallo de consulta → `role="alert"` distinto del 404; fallo de valoraciones → alerta, no «sin valoraciones»; sin `console.*`) · D-08 ✔.

Criterios de aceptación comprobados:
- Ejecuté `next start` contra producción. `/casas/c4ec8be2-…` devuelve 200 con título «Casona de piedra … | Alquería», 3 `<img>` con alt «<título>: foto N de 3» y URLs `…/house-photos/<id>/0.webp`, «Anfitrión: Carmen Ruiz Ortega», precio, datos, servicios y estado vacío de valoraciones. No hay emails, `host_id` ni `role` en el HTML.
- Probé `abc`, `%27%3B--`, `%25`, un UUID inexistente y un id de 3000 caracteres. Todos muestran la UI «Casa no encontrada», con `<meta name="robots" content="noindex">` y título «Casa | Alquería». Con `isValidHouseId` anulado, el test de queries falla, así que ningún id raro llega a la consulta.
- Comprobé el DOM final con Chrome headless: el 404 se renderiza correctamente.
- No se tocaron `docs/` (el único cambio es el `PROGRESS.md` del Orquestador), seed, `.env*` ni migraciones. No hay botón «Reservar».

Mutaciones manuales en copia del scratchpad. 12 de 13 mutaciones fueron detectadas por los tests:
- redondeo de la media (`floor` sin sumar `count`)
- conteo de la distribución
- orden de fotos (invertido y sin `sort`)
- orden de valoraciones (más antiguas primero)
- `trim` de nombres
- nombre genérico del autor
- `.in("id", …)`
- validación del id
- manejo de `error` en `fetchHouseDetail`
- comentario vacío
- error de valoraciones frente a estado vacío
- `alt` de las fotos

La mutación que sobrevivió: `starShare` con `Math.floor` en lugar de `Math.round`. El test solo usa 1/4, 1/3 y 3/3, que no distinguen `floor` de `round`; ver observación 2.

Sobre la limitación del 404 con HTTP 200: no es FAIL.
- La doc de Next 16.4.6 confirma la afirmación de Develop. Fuentes: `node_modules/next/dist/docs/01-app/02-guides/streaming.md` (sección «Status codes», l. 617–675), `03-file-conventions/loading.md` (l. 101–126) y `04-functions/not-found.md` (l. 193–195). Con Cache Components el shell prerenderizado inicia la respuesta con 200; un `notFound()` en tiempo de petición dentro de la página renderiza el not-found y añade `noindex`. La propia doc indica que un 404 HTTP real en petición exige Proxy (rewrite o respuesta 404 antes de renderizar).
- No veo una vía razonable dentro de `src/app/casas/` que Develop haya pasado por alto: `generateStaticParams` solo da 404 en prerender para los params listados, y `dynamicParams` no resuelve ids desconocidos.
- Ningún criterio de SPEC ni de DIRECTRICES exige un código HTTP 404; «404 propio» se cumple con la UI y el `noindex`.
- Conviene que el Orquestador lo anote en `PROGRESS.md` como decisión o deuda para T05 o T16 (404 real vía `proxy.ts`).

Observaciones no bloqueantes (no incumplen ningún criterio escrito):
1. `src/app/casas/[id]/not-found.tsx`: el 404 se renderiza en el DOM final sin `<main>`. La `<main>` de la página queda reemplazada y el layout raíz no tiene landmark. Sugerencia: envolver el contenido en `<main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-6 py-8">`. Opcional: título de pestaña «Casa no encontrada | Alquería» en lugar del genérico «Casa | Alquería».
2. `src/lib/reviews/stats.ts:50` (`starShare`): su test no distingue `Math.round` de `Math.floor`. Sugerencia: añadir el caso `starShare(2, 3) === 67` en `stats.test.ts`. Solo afecta al ancho de las barras.
3. `src/components/house/reviews-section.tsx`: el orden de la lista en el componente depende del orden recibido. El orden está cubierto en `reviews.test.ts` (`parseReviewRows` y `sortReviewsNewestFirst`), así que es suficiente.
