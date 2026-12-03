# T18 — Eliminar casa desde la web

## Iteración 1 — FAIL
VEREDICTO: FAIL
Tarea: T18 — Eliminar casa desde la web (solo anfitrión dueño)
Checks (ejecutados por mí): lint ✔ typecheck ✔ test ✔ (81 ficheros, 1149 tests) build ✔ (ruta `/anfitrion/casas/[id]/eliminar` presente) test:db ✔ (426 comprobaciones)

Hay un único fallo, de texto, pero el criterio no permite aprobar con fallos pendientes, ni siquiera menores.

**Fallo**
1. [D-07 / honestidad del mensaje al usuario] `src/components/host-panel/delete-house.tsx:64-65` (+ test en `src/components/host-panel/delete-house.test.tsx:23` y `:26`) — La confirmación dice «se borrarán también sus fotos y sus valoraciones». Es inexacto: una casa que se puede eliminar no tiene ninguna reserva, y `reviews` exige una reserva (`bookings` en `supabase/migrations/20261202120000_schema.sql`, FK compuesta). Por tanto una casa eliminable nunca tiene valoraciones, y el aviso promete un borrado que no puede darse. El propio Develop lo reconoce en la cabecera de `supabase/tests/97_delete_house.sql`.
   Corrección: dejar «se borrarán también sus fotos» en el texto y actualizar la aserción y el título del test (`it` de la línea 23 y `expect` de la línea 26). Opcionalmente, en el comentario de `src/lib/houses/delete.ts:28`, quitar «y valoraciones» o matizarlo.

**Verificado y correcto**
- **(1) Seguridad:**
  - Hice mutaciones en copias del scratchpad (`/tmp/claude-1000/s/529870651931/scratchpad/mut2` y `.../mut3`), sin tocar el repo.
  - Sobre la lógica nueva, estas mutaciones hacen fallar algún test: quitar el check `hasBookings`, quitar el filtro `host_id` del DELETE, quitar el check de rol, quitar el `not_found`, quitar la traducción del 23503, ignorar el `0 filas`, ignorar el error de Storage y poner `orphan` siempre a `false`. También lo hacen quitar `host_id` en `fetchDeletableHouse`, poner `hasBookings` siempre a `false`, quitar la rama de reservas de la vista y no validar el flag `eliminada`.
  - Una mutación sobrevive: cambiar `z.guid()` por `z.string()` en `src/lib/houses/delete.ts`. Es redundante porque `isValidHouseId` en `fetchDeletableHouse` también rechaza ids inválidos y el comportamiento observable es idéntico, así que no lo cuento como fallo.
  - Sobre el SQL (con Docker):
    - Quitar `host_id` de la política de DELETE de `houses` falla en `10_rls_and_rules.sql`. Con solo `97_delete_house.sql` también falla, en «otro host no borra la casa de host1».
    - Cambiar `bookings.house_id` a `on delete cascade` falla en `97_delete_house.sql` («el dueño no borra una casa con una reserva confirmada (23503)»).
    - Dar `grant delete` sobre `bookings` falla en `10_rls_and_rules.sql` (C-05).
- **(2) Orden y fallos:**
  - Orden: sesión y rol, zod del id, casa propia sin reservas, rutas de `house_photos` desde la BD, borrar objetos de Storage y DELETE de `houses` con `.eq("host_id")` y `.select("id")`.
  - Si Storage falla con un error, no se borra nada.
  - Con 23503 en la carrera solo pueden perderse fotos: si se borraron todos los objetos se borran las filas de `house_photos` y se avisa de resubir; si fue parcial se avisa sin borrar filas.
  - Nunca se borran reservas, y los mensajes son honestos. El DELETE a 0 filas da «no encontrada».
  - `97_delete_house.sql` prueba por qué los objetos van antes que la casa (la política de Storage comprueba contra `houses`).
- **(4) Seguridad de la action:** `deleteHouseAction` valida el id con zod y la sesión y el rol salen del servidor. El redirect es siempre a `/anfitrion?eliminada=ok|huerfana`, una constante construida por la app. El aviso usa un flag validado por `parseDeletedParam`, nunca texto libre. Con `next start`, un visitante a `/anfitrion/casas/abc/eliminar` recibe 307 al login con `next` codificado, y `?eliminada=<script>` queda codificado.
- **(5) Tras borrar:** se revalidan `/casas/<id>`, `/` y `/anfitrion`. La ficha pasa a `not_found` («Casa no encontrada» por `generateMetadata`, como en T16).
- **(6) README:** las cifras son exactas (1149 tests y 426 SQL, los ejecuté), y la ruta, la regla H-03 y el apartado «Con más tiempo» son coherentes con el código. No hay frases residuales tipo «no se pueden borrar casas» en `README.md`.
- **(7) Test de HTML:** es genuino. Con reservas comprueba `not.toContain("<form")`, `not.toContain("<button")` y `not.toContain("Eliminar definitivamente")`. Las mutaciones de la rama de reservas fallan.
- **(8) Accesibilidad:** los enlaces «Eliminar» llevan el título en `sr-only`, probado con regex en `host-houses.test.tsx`. La confirmación tiene un `<h1>`, `section aria-labelledby`, botón y enlace «Cancelar» y `role="alert"` o `role="status"` según el caso.
- **Sin cambios no previstos:** no hay migración, `package.json` no cambia, y en `docs/` solo se tocan `SPEC.md` y `PROGRESS.md`. `service_role` no aparece. No usa `window.confirm` y es un `<form action>`, así que funciona sin JavaScript.

El servidor de `next start` (PID 65798, más sus procesos padre) está parado, y no queda nada escuchando en el puerto 3918.

## Iteración 2 — PASS
VEREDICTO: PASS
Tarea: T18 — Eliminar casa desde la web (solo anfitrión dueño), iteración 2

Checks (ejecutados por mí): lint ✔ typecheck ✔ test ✔ (81 ficheros, 1149 tests) build ✔ (ruta `/anfitrion/casas/[id]/eliminar` presente)
Reglas verificadas: D-01 ✔ D-02 ✔ D-03 ✔ D-04 ✔ D-05 ✔ D-06 ✔ D-07 ✔ D-08 ✔, H-03 ✔ (sin cambios respecto a la iteración 1)

El fallo de la iteración 1 está corregido.

- **Alcance del diff:** `git diff HEAD` (HEAD = 60ac3c7) toca solo estos tres ficheros: `src/components/host-panel/delete-house.tsx`, `src/components/host-panel/delete-house.test.tsx` y `src/lib/houses/delete.ts`.
  - El texto de la confirmación ahora es «…y se borrarán también sus fotos. Si prefieres conservarla, pulsa «Cancelar» y no se borrará nada.»
  - El título del `it` y el `expect` del test se actualizaron.
  - El comentario del paso 4 de `delete.ts` dice «las filas de sus fotos caen en cascada; una casa sin reservas no puede tener valoraciones».
  - SQL, README, migraciones, `docs/` y `package.json` no cambian, así que no hay regresiones respecto a lo ya verificado.
- **Menciones a «valoraciones» ligadas al borrado de casas:** ya no queda ninguna que sea inexacta. Las que quedan (grep sobre `src/components/host-panel`, `src/lib/houses`, `src/app/anfitrion`, `supabase/tests/97_delete_house.sql` y `README.md`) son estas:
  - El comentario de `delete.ts:28` y el de `supabase/tests/97_delete_house.sql:21` explican que una casa sin reservas no puede tener valoraciones, y son exactos.
  - Las de `src/lib/houses/queries.test.ts` no tienen que ver con el borrado.
  - La línea del README sobre editar o borrar valoraciones tampoco.
- **Mutación en copia del scratchpad:** la aserción `toContain("se borrarán también sus fotos")` cubre el texto nuevo. Sin mutar pasan 8 de 8 y, si se quita la frase de las fotos, falla un test.

Observación no bloqueante: el test no impide que vuelva a aparecer «y sus valoraciones» en el texto. Probé esa mutación y los 8 tests siguen pasando, porque `toContain` solo comprueba el prefijo «se borrarán también sus fotos». Sería más sólido añadir `expect(html).not.toContain("valoraciones")` en ese `it`. No lo marco como fallo porque el comportamiento pedido está cubierto y el texto actual es correcto.
