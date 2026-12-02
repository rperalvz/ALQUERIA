# T09 — Mis reservas + cancelar (guest)

## Iteración 1 — PASS

VEREDICTO: PASS
Tarea: T09 — «Mis reservas» (guest) + cancelar (iteración 1)
Checks: lint ✔ typecheck ✔ test ✔ (452/452) build ✔ test:db ✔ (226 comprobaciones)
Reglas verificadas: C-01 ✔ C-02 ✔ C-03 ✔ C-04 ✔ C-05 ✔ P-01 ✔ D-01 ✔ D-02 ✔ D-03 ✔ D-04 ✔ D-05 ✔ D-06 ✔ D-07 ✔ D-08 ✔

Criterios de aceptación:
1. ✔ `/mis-reservas` agrupa las reservas en Próximas, En curso y pasadas y Canceladas. Cada reserva muestra la casa con enlace, las fechas, las noches, los huéspedes, el `total_price` de BD y el estado. «Cancelada por ti», «por el anfitrión» y «Cancelada» salen de `cancelled_by` comparado con el id de la sesión. `MY_BOOKINGS_SELECT` no incluye `profiles` y hay un test que lo comprueba. Tiene estado vacío con enlace al catálogo, y si falla la lectura o llega una fila malformada muestra `role="alert"`, nunca una lista vacía.
2. ✔ La confirmación es accesible y en dos pasos: el foco va a la pregunta y vuelve al botón, y los nombres llevan la casa y las fechas en `sr-only`. La cancelación usa `supabase.rpc("cancel_booking", { booking_id })`. El cliente falso del test no tiene `update`, y `40_cancel_flow.sql` comprueba que un UPDATE o DELETE directo no tiene efecto. El aviso `role="status"` solo aparece si el id de la URL es una reserva cancelada por el propio usuario. C-04 se comprueba en BD de punta a punta: cancelar, comprobar que el catálogo ve la casa libre y volver a reservar las mismas fechas.
3. ✔ El botón solo se pinta en las próximas (`canCancel`, con `check_in > hoy` de Madrid). La action rechaza con «alreadyStarted» las reservas que empiezan hoy (en UTC todavía es ayer) y las pasadas, y con «alreadyCancelled» las ya canceladas. Las dos ramas están testeadas y la BD las vuelve a comprobar.
4. ✔ La consulta previa filtra por `guest_id = user.id`, así que una reserva ajena no se encuentra y el RPC no se llega a llamar. En BD, el RPC devuelve 42501 para el guest ajeno y para el visitante. Un host recibe `onlyGuests` antes de tocar la BD. Con `next start`, un visitante que pide `/mis-reservas` recibe un 307 a `/login?next=%2Fmis-reservas`, y la página usa `PanelShell role="guest"`.
5. ✔ C-01..C-04 tienen tests unitarios (`cancel.test.ts`, `my-bookings.test.ts`, `queries.test.ts`, `errors.test.ts`, `my-bookings.test.tsx`) y de BD (`40_cancel_flow.sql`). Lint, typecheck y build pasan sin warnings. El build ya no da el error de prerender en `/`, y `/mis-reservas` sale como Partial Prerender sin errores.
6. ✔ No hay nada fuera de alcance. Develop solo ha tocado `src/` y `supabase/tests/40_cancel_flow.sql`: ni migraciones, ni seed, ni `.env*`, ni `.claude/`. Los cambios en `docs/` son del Orquestador. No hay panel ni cancelación del host en la UI, ni valoraciones. Para T12 solo queda un comentario reservando el hueco.

Pruebas de mutación (en una copia en el scratchpad; el repo no se ha tocado). Los tests detectan 18 de 19 mutaciones:
- `my-bookings.ts`: `canCancel` con `>=` o sin comprobar el estado, etiquetas intercambiadas, sin la rama de `null`, `stayPhase` con `>=` en la entrada o en la salida.
- `cancel.ts`: sin el filtro `guest_id`, sin la comprobación de ya cancelada, sin `canCancel`, sin la comprobación de rol, hoy en UTC en lugar de Madrid, ignorando el error del RPC.
- `errors.ts`: 42501, P0002 y las dos ramas de 55000 cambiadas por el mensaje genérico.
- `my-bookings.tsx`: aviso de éxito sin comprobar quién canceló.

La única que pasa los tests es enseñar siempre el botón en el grupo «Próximas». Es equivalente: ese grupo ya cumple `canCancel` por cómo se construye.

Otras comprobaciones:
- No hay `console.*`, `any`, `@ts-ignore` ni `eslint-disable` en el código nuevo.
- `"use client"` solo está en `cancel-booking-form.tsx` (estado y eventos) y en `cancel-success.tsx` (foco).
- No hay datos en caché (`use cache` o `unstable_cache`), así que la disponibilidad que se ve tras cancelar no se queda obsoleta.

Observación (no bloquea): el aviso sigue visible si se recarga la página con `?cancelada=<id>`, porque el parámetro se queda en la URL. Encaja con la decisión que tomó Develop.

Archivos revisados:
- src/app/mis-reservas/page.tsx
- src/lib/bookings/actions.ts
- src/lib/bookings/cancel.ts
- src/lib/bookings/my-bookings.ts
- src/lib/bookings/queries.ts
- src/lib/bookings/errors.ts
- src/lib/bookings/form-state.ts
- src/components/my-bookings/ (my-bookings.tsx, booking-item.tsx, cancel-booking-form.tsx, cancel-success.tsx, my-bookings.test.tsx)
- supabase/tests/40_cancel_flow.sql
