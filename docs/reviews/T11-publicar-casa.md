# T11 — Publicar casa

## Iteración 1 — PASS

VEREDICTO: PASS
Tarea: T11 — Publicar casa (host), iteración 1
Checks: lint ✔ (0 warnings) typecheck ✔ test ✔ (44 archivos, 638 tests) build ✔ (aparece /anfitrion/casas/nueva, sin warnings) test:db ✔ (286 comprobaciones, incluido 60_publish_house.sql)
Reglas verificadas: H-01 ✔ H-02 ✔

Directrices:
- D-01 ✔ checks en verde.
- D-02 ✔ sin `any`, `@ts-ignore` ni `as any` en el código nuevo.
- D-03 ✔ `publishHouseAction` pasa por `publishHouse`, que valida con zod (`publishHouseSchema`) antes del INSERT.
- D-04 ✔ no hay secretos ni cambios en `.env*`.
- D-05 ✔ no hay migraciones ni tablas nuevas. Lo único que cambia en `supabase/` es `supabase/tests/60_publish_house.sql`.
- D-06 ✔ el único `"use client"` nuevo es `publish-house-form.tsx` (usa `useActionState`). `host-houses.tsx`, `no-photo.tsx` y la página son Server Components.
- D-07 ✔ `publishErrorMessage` traduce 42501, 23514 por constraint, 22003 y PGRST301/303, y el resto cae en un mensaje genérico sin filtrar texto de la BD. `fetchOwnHouses` devuelve `error` en vez de una lista vacía engañosa y el panel lo muestra con `role="alert"`. No hay `console.*`.
- D-08 ✔ hay tests de toda la lógica nueva y de los componentes.

Criterios de aceptación:
1. ✔
   - El aviso reutiliza `CancelSuccess`, que es un `<p role="status">`. Solo sale si el id de `?publicada=` es UUID y es de una casa de `fetchOwnHouses` (filtra por `host_id`). Lleva enlace a `/casas/<id>`.
   - Las casas salen en «Tus casas», y el catálogo y el filtro las leen de `houses`; esto último lo cubre un test de BD (`60_publish_house.sql`).
   - Sin fotos, la casa muestra `NoPhoto`.
2. ✔
   - Cada campo tiene su mensaje. `FormField` y `FieldShell` enlazan `aria-describedby` y `aria-invalid`, y `FormMessage` pone el `role="alert"` general.
   - Si la validación falla no se inserta nada, y un test lo comprueba.
   - Los `values` devueltos evitan que el formulario se vacíe.
3. ✔
   - `PanelShell role="host"` protege la ruta. `requiredRoleForPath("/anfitrion/casas/nueva")` devuelve `host` y tiene test.
   - `publishHouse` rechaza `null` y `guest` antes de tocar la BD. El INSERT nunca incluye `host_id` ni `id`.
   - Las políticas RLS rechazan en BD a un guest, a un visitante y a un host que manda el `host_id` de otro.
4. ✔ `provinces.test.ts` comprueba 52 entradas, sin duplicados y que incluye las del seed (importa `SEED_HOUSES`). `60_publish_house.sql` cubre H-01 y H-02 con el INSERT exacto de la app.
5. ✔ `NoPhoto` es un SVG con `role="img"` y `aria-label` (decorativo con `aria-hidden` si no hay etiqueta) y acepta `className`. Sustituye los marcadores en `house-card.tsx` y `photo-gallery.tsx`, y los tests lo comprueban.
6. ✔ Los tests de T06–T10 siguen pasando. El cambio en `host-bookings.test.tsx` es el esperado: el estado vacío ahora lleva el enlace a publicar.
7. ✔ No hay editar casa, fotos, estadísticas, valoraciones, filtro de precio, migraciones, seed, `.env*`, `docs/` ni `.claude/`.

Pruebas de mutación (copia en el scratchpad; el código original quedó intacto). Fallaron los tests con cada una de estas mutaciones:
- quitar la comprobación `role !== "host"`;
- quitar la comprobación `user === null`;
- añadir `host_id` al INSERT;
- saltarse la validación zod;
- cambiar `.select("id")`;
- `gt(0)` por `gte(0)`;
- permitir más de 2 decimales;
- `min(1)` por `min(0)` en huéspedes y dormitorios;
- `z.enum(PROVINCES)` por `z.string`;
- quitar `.trim()` del título;
- cambiar el tope de precio;
- quitar el reemplazo de la coma decimal.

Una mutación sobrevivió: quitar `.int()` de huéspedes y dormitorios. Es equivalente, porque la regex `^-?\d+$` y el `.max()` ya lo cubren, así que no es un fallo.

Respuestas a las dudas de Develop:
- `booking-item.tsx` (miniatura «Sin foto» pasa a `NoPhoto` decorativo): aceptable. Es el mismo marcador de texto que se sustituye en otros sitios, el cambio es mínimo y sus tests pasan. No cuenta como alcance indebido.
- `CancelSuccess` reutilizado: aceptable. Su nombre ya no refleja su uso, pero ninguna directriz exige renombrarlo. Si se quiere, renombrarlo a un `SuccessNotice` genérico es una tarea de limpieza aparte, porque toca archivos de T09 y T10. Para pulirlo, podría hacerlo el Orquestador en T16.

Nota no bloqueante: `publish-house-form.test.tsx` solo comprueba el estado inicial del formulario, no el render con errores. Es el mismo criterio que los formularios de T05 y T08, y la lógica de errores sí está cubierta en `publish.test.ts`, `publish-schema.test.ts` y `publish-errors.test.ts`.

Archivos revisados:
- `src/lib/houses/` (`provinces.ts`, `publish-limits.ts`, `publish-schema.ts`, `publish-errors.ts`, `publish-form-state.ts`, `publish.ts`, `actions.ts`, `host-houses.ts` y sus tests)
- `src/app/anfitrion/casas/nueva/page.tsx`
- `src/components/host-panel/` (`publish-house-form.tsx`, `host-houses.tsx`)
- `src/components/house/no-photo.tsx`
- `supabase/tests/60_publish_house.sql`
