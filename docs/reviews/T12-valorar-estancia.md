# T12 — Valorar estancia terminada

## Iteración 1 — PASS

VEREDICTO: PASS
Tarea: T12 — Valorar estancia terminada
Checks: lint ✔ typecheck ✔ test ✔ (50 archivos, 722 tests) build ✔ (sin avisos) test:db ✔ (340 comprobaciones, 0 "not ok")
Directrices: D-01 ✔ D-02 ✔ D-03 ✔ D-04 ✔ D-05 ✔ (no hay tablas nuevas) D-06 ✔ D-07 ✔ D-08 ✔
Reglas verificadas: V-01 ✔ V-02 ✔ V-03 ✔ P-01 ✔ (no cambia: los nombres de los autores siguen saliendo de `profile_names`)
Criterios de aceptación: 1 ✔ 2 ✔ 3 ✔ 4 ✔ 5 ✔ 6 ✔ 7 ✔

### Cómo lo he comprobado

**Checks.** He ejecutado `npm run lint`, `typecheck`, `test`, `build` y `test:db` sobre el árbol de trabajo. Todos han terminado con código 0. El build no muestra avisos y `/mis-reservas/[id]/valorar` sale como Partial Prerender.

**Revisión del diff contra D-01..D-08:**
- No hay `any`, `@ts-ignore`, `console.*`, `eslint-disable` ni referencias a `service_role` o secretos en los archivos nuevos.
- D-03: zod valida `bookingId` (guid), la nota (regex `^\d$` + refine 1–5) y el comentario. El comentario se normaliza (CRLF a LF, sin espacios al principio ni al final) y se cuenta por puntos de código, igual que `char_length`.
- D-06: `"use client"` solo está en `review-form.tsx`, que lo necesita por `useActionState`. `ReviewStay`, `ReviewAction` y `MyReviewSummary` son de servidor.
- D-07:
  - `reviewErrorMessage` traduce 23505, 42501, 23514 (distingue `reviews_rating_range` de `reviews_comment_length`), 23503, PGRST301/303 y un genérico.
  - Los fallos de lectura de la action, de la página y de «Mis reservas» terminan en una alerta, nunca en una lista vacía ni en un «Valorar» falso.
  - `getCurrentUser` va en try/catch dentro de la action.

**Criterio 2 (quién ve el formulario):**
- `PanelShell role="guest"` bloquea a quien no es guest, y el proxy ya protege `/mis-reservas/*`.
- `fetchReviewTarget` filtra por `guest_id`, así que una reserva ajena da `not_found` con un mensaje claro.
- `ReviewStayView` muestra el formulario solo si el resultado es `eligible`. Los casos cancelada, no terminada (con la fecha de salida), ya valorada (con la valoración existente) y error tienen cada uno su aviso y un enlace de vuelta.
- En la action, el orden es el que describe Develop y "hoy" se calcula con `todayMadrid(now)`. Hay un test para la frontera "UTC todavía en el día anterior, Madrid ya en hoy".

**Criterio 3 (INSERT):**
- El INSERT envía solo `{booking_id, rating, comment}`. Lo comprueban `create.test.ts` y el test de HTML del formulario (que no contenga `house_id` ni `guest_id`).
- En la BD, `70_reviews.sql` comprueba que el trigger sobrescribe `house_id`/`guest_id` aunque el cliente mande otros valores.

**Criterio 4 («Mis reservas» y ficha):**
- Hay dos consultas en paralel (`fetchMyBookings` + `fetchMyReviews`), las dos filtradas por `guest_id`, así que no hay N+1.
- En «En curso y pasadas», las terminadas sin valorar muestran el enlace «Valorar estancia» y las valoradas muestran «Tu valoración: N★» con el comentario.
- Tras guardar se llama a `revalidatePath` para `/mis-reservas` y `/casas/<houseId>`. El aviso `?valorada=` solo aparece si la reserva es suya y ya tiene valoración.
- La ficha la cubre en la BD el caso «anon ve el nº y la media nuevos».

**Criterio 5 (sin JS y aviso):**
- Las notas son radios nativos dentro de un `fieldset`/`legend`, y el formulario usa `useActionState` con una Server Action (mejora progresiva).
- El aviso «La valoración es definitiva…» está enlazado al botón con `aria-describedby`. Hay test.

**Pruebas de mutación** (copias en el scratchpad, ejecutando `run.sh` completo en cada una):

| Mutación | Resultado |
|---|---|
| RLS V-01: quitar `b.status = 'confirmed'` | MATADA |
| RLS V-01: quitar `b.check_out <= today_madrid()` | MATADA |
| RLS V-01: `<=` cambiado a `<` (sale hoy) | MATADA (lo detecta 10_ y también 70_) |
| RLS V-01: quitar las dos comprobaciones de propietario (`guest_id = auth.uid()` y `b.guest_id = auth.uid()`) | MATADA |
| V-02: quitar `UNIQUE(booking_id)` | MATADA |
| V-03: nota `between 0 and 6` | MATADA |
| V-03: comentario `<= 1001` | MATADA |
| V-03: `char_length` cambiado a `octet_length` | MATADA (el caso de 1000 emojis) |
| Demo: quitar el ENABLE del trigger y la comprobación final | MATADA («demo (1.ª): el trigger de R-02 queda activo») |
| Demo: quitar `continue when exists` | MATADA (falla la 2.ª ejecución) |
| Demo: quitar la comprobación previa de R-01 | MATADA (salta el EXCLUDE con otro mensaje y el test del mensaje claro falla) |
| Demo: `guests = 2` fijo en lugar de `least(2, v_max)` | MATADA (R-03, h1 tiene capacidad 1) |
| Demo: quitar `check_out <= v_today` del INSERT de valoraciones | SOBREVIVE, pero es una mutación equivalente: las 4 reservas valoradas son siempre pasadas confirmadas por construcción, así que el filtro solo es defensivo |

**Criterio 6 (script demo), revisión de seguridad para producción:**
- **Solo inserta.** No hay ningún UPDATE ni DELETE, y todos los ids son fijos con el prefijo `d0000000-de00-4000-8000-`. Las valoraciones solo se insertan sobre reservas de demo del inquilino de prueba.
- **Trigger dentro de una sola sentencia.** `DISABLE TRIGGER bookings_10_check_in_not_past` está dentro de un único bloque `DO`, sin `EXCEPTION` que trague errores, y a su vez dentro de `begin/commit`. Si algo falla después de desactivarlo, el DDL se deshace junto con todo lo demás.
  - El test 5 de `80_demo_history.sql` lo comprueba: provoca un choque con R-01 después del DISABLE y verifica que no queda nada insertado y que el trigger sigue activo (`tgenabled = 'O'`).
  - Antes del commit se comprueba que el trigger vuelve a estar activo y, si no, se aborta todo.
  - El bloqueo SHARE ROW EXCLUSIVE impide que otra sesión inserte reservas mientras el trigger está desactivado.
- **Sin solapes.** He calculado las fechas y las 12 reservas no se solapan entre sí en ninguna casa. La que cruza de mes, con hoy = 2026-12-02, va del 2026-07-30 al 2026-08-03.
- **Reglas que se siguen aplicando.** R-03 y R-04 los siguen garantizando los triggers activos. Las FK de `cancelled_by` y los roles se comprueban antes de insertar. Si falta un usuario, el rol no es el esperado, hay menos de 3 casas o hay un solape, el script falla con un mensaje claro.
- **Idempotente.** La 2.ª ejecución deja los mismos recuentos.
- **Queda margen para probar.** Quedan 2 pasadas confirmadas sin valorar (06 y 08), y está comprobado que el inquilino puede valorar una de ellas con RLS.

### Producción (MCP)

En esta sesión no tengo herramientas `mcp__supabase__*`, así que **no he podido hacer las tres comprobaciones de producción**:
- `visible_profile_names` con `h.host_id = ( SELECT auth.uid()`.
- Que `bookings` sea propiedad de `postgres`.
- El nombre del trigger en producción.

En local, el nombre `bookings_10_check_in_not_past` coincide con la migración `20261202120100_functions_triggers.sql`, que es la que está aplicada en producción según PROGRESS. Si en producción `bookings` no fuese de `postgres`, el `ALTER TABLE` fallaría con "must be owner" y todo se desharía, sin dejar la BD en mal estado. Aun así, conviene hacer las tres comprobaciones antes de que el usuario ejecute el script.

### Observaciones (no bloqueantes)

1. En la política de INSERT de `reviews`, las cláusulas `guest_id = auth.uid()` y `b.guest_id = auth.uid()` se cubren la una a la otra (el trigger copia `guest_id` de la reserva), igual que `b.house_id = reviews.house_id`. Por eso quitar solo una de ellas no lo detecta ningún test. Es el esquema de T03, no un hueco de T12.
2. El diff de `docs/PROGRESS.md` (lo editó el Orquestador) quita la entrada «Pendiente del usuario antes de subir: aplicar `20261202150000_host_guest_names.sql`…». Sin MCP no he podido confirmar que esa migración esté aplicada en producción. Conviene confirmarlo antes de dar la nota por resuelta.
3. Al pegar el script, el SQL Editor de Supabase puede avisar de operación "destructiva" por el `ALTER TABLE`. Merece una línea en las instrucciones para el usuario.
4. El texto del enlace es «Valorar estancia» (con la casa y las fechas en `sr-only`). Lo considero válido para el criterio «Valorar».

**Nota del Orquestador:** la observación 2 queda como comprobación pendiente del usuario en `PROGRESS.md` (junto con el propietario de `bookings` y el nombre del trigger), porque ni Develop ni Testing tenían acceso al MCP de Supabase en esta sesión.
