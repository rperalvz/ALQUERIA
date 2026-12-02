# T10 — Panel host: reservas + cancelar

## Iteración 1 — PASS

VEREDICTO: PASS
Tarea: T10 — Panel host: reservas de mis casas + cancelar (iteración 1)
Checks: lint ✔ typecheck ✔ test ✔ (519) build ✔ test:db ✔ (261, incluidos los de T03–T09)
Reglas verificadas: P-01 (ampliada) ✔ C-01 ✔ C-02 ✔ C-03 ✔ C-04 ✔ C-05 ✔ D-01 ✔ D-02 ✔ D-03 ✔ D-04 ✔ D-05 ✔ D-06 ✔ D-07 ✔ D-08 ✔
Criterios de aceptación: 1 ✔ 2 ✔ 3 ✔ 4 ✔ 5 ✔ 6 ✔ 7 ✔ (el diff solo toca `src/` y `supabase/`; no cambia el seed, `.env*`, `docs/` ni `.claude/`)

Seguridad de la migración (`supabase/migrations/20261202150000_host_guest_names.sql`)
- Solo expone `id` y `full_name`. Mantiene SECURITY DEFINER, `search_path = ''`, nombres cualificados y el esquema `private` sin USAGE. Hace `revoke all … from public` y da EXECUTE solo a anon y authenticated, igual que la versión de T05. Lleva `begin`/`commit` y la firma no cambia, así que `create or replace` funciona y la vista `profile_names` queda intacta.
- `auth.uid()` lee GUCs de la petición (`request.jwt.claim.sub` o `request.jwt.claims`), y SECURITY DEFINER no las cambia. Lo he probado en Postgres local con un test extra que usa `request.jwt.claims` en JSON, el formato actual de PostgREST:
  - host1 ve a su inquilino;
  - host2 no lo ve;
  - el guest no se ve a sí mismo;
  - anon no ve nada.
- Se puede volver a ejecutar: con la migración aplicada dos veces (copiada como una segunda migración), pasan las 261 comprobaciones más mis 4 extra.
- Linter: no espero avisos nuevos. La función sigue en un esquema no expuesto, con `search_path` fijo; la vista sigue siendo `security_invoker`; los GRANT son los mismos que ya había. No he podido ejecutar el linter de Supabase.

Pruebas de mutación de SQL (copias en el scratchpad, `run.sh` completo): 9 de 9 detectadas.
- M1, quitar `and h.host_id = (select auth.uid())`: falla 10_rls_and_rules (P-01 de T05).
- M2, `b.guest_id = p.id` cambiado por `p.id = p.id`: falla 50_host_panel.
- M3, `grant execute … to public`: falla 50_host_panel (sin EXECUTE para PUBLIC).
- M4, `security invoker`: falla 10_rls_and_rules.
- M5, sin `set search_path`: falla 10_rls_and_rules.
- M6, `join houses on true` (cross join): falla 50_host_panel.
- M7, solo reservas confirmadas: falla 50_host_panel (deja de verse la cancelada).
- M8, `or auth.uid() is null` (fuga a anon): falla 10_rls_and_rules.
- M9, `grant usage on schema private` a anon y authenticated: falla 10_rls_and_rules.

Mutaciones de la app (copia del repo en el scratchpad, vitest): 29 de 32 detectadas.
- Detectadas en `host-cancel.ts`: quitar `.eq("houses.host_id")`, quitar `!inner`, quitar la comparación en el código, quitar la comprobación de rol, el mensaje sin sesión y la validación zod.
- Detectadas en `cancel.ts` (compartido con T09): quitar «ya cancelada», quitar `canCancel`, calcular hoy en UTC y usar los mensajes del guest en el host.
- Detectadas en `host-bookings.ts`: quitar el filtro por casas, `guest_id` nullable, el nombre vacío, el texto «Inquilino», el filtro sin UUID y el filtro vacío.
- Detectadas en `queries.ts`: quitar `.eq("host_id")`, aceptar una casa ajena, quitar `no-houses` y que la lectura de nombres lance.
- Detectadas en las etiquetas: un id ajeno etiquetado como inquilino, el viewer guest, el viewer por defecto host y `bookingStatusText` sin viewer.
- Detectadas en la UI: aviso sin comprobar el autor, sin viewer, sin nombre, sin `role="alert"` y el formulario con la audiencia de guest.

Sobrevivieron 3. Ninguna incumple una regla:
- `ui: boton siempre`, en `src/components/host-panel/host-bookings.tsx:164`. Es una mutación equivalente: en «Próximas» solo hay reservas confirmadas con `check_in` > hoy, así que `canCancel` siempre es cierto ahí. La action y `cancel_booking` vuelven a comprobarlo.
- `q: set casas en vez de filtradas`, en `src/lib/bookings/queries.ts:804`. Si la comprobación extra usara todas las casas del host en vez de la filtrada, ningún test lo detectaría. No afecta a la seguridad: la consulta ya filtra con `.in("house_id", [id])` y nunca se muestran casas ajenas. Si se quiere cerrar, basta un test con `?casa=H1` cuya respuesta incluya una fila de H2 y que espere `error`.
- `act: sin revalidar mis-reservas`, en `src/lib/bookings/actions.ts`. La envoltura de Next de la Server Action no tiene tests unitarios, igual que en T09; la lógica está en `host-cancel.ts`, que sí está cubierta.

Regresiones de T09: ninguna. `groupMyBookings` genérica, `cancellationLabel` y `bookingStatusText` con el guest por defecto, `BookingSection` y `CancelBookingForm` con props opcionales y `cancelCheckedBooking` compartida mantienen el comportamiento anterior. Pasan sus tests (my-bookings, cancel, errors) y 40_cancel_flow.

Comparación con producción: no la he hecho. En esta sesión no tenía las herramientas `mcp__supabase__*`, así que no he podido leer en producción el estado actual de `private.visible_profile_names()`. No he escrito nada en producción.
