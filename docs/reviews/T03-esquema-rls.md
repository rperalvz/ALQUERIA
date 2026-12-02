# T03 — Esquema + RLS + restricciones

## Iteración 1 — FAIL

```
VEREDICTO: FAIL
Tarea: T03 — Esquema + RLS + restricciones
Checks: lint ✔ typecheck ✔ test ✔ (17) build ✔ · `npm run test:db` ✔ (120 comprobaciones). `docker ps -a` no muestra ningún contenedor `alqueria-*` después.

Probé 34 mutaciones, cada una en una copia temporal de `supabase/` en el scratchpad (las copias y el script ya están borrados y el repo no se ha tocado). 32 hacen fallar algún test, así que esas comprobaciones son reales. Las 2 que sobreviven son estos fallos:

1. [R-05] supabase/tests/10_rls_and_rules.sql:520-525 — El test "R-05: un host no reserva su propia casa" da un falso positivo. Si se borra la cláusula R-05 de la política de INSERT (`and not exists (select 1 from public.houses h where h.id = bookings.house_id and h.host_id = (select auth.uid()))`, en 20261202120200_rls_policies.sql:197-200), los 120 tests siguen pasando. El 42501 lo provoca R-06 (host1 no tiene rol `guest`), no R-05, así que ninguna aserción comprueba la regla R-05.
   Corrección: aislar R-05. Como sistema (`tests.logout()`), insertar una casa con `host_id = tests.id('guest1')`; postgres se salta el RLS y la FK hacia profiles se cumple. Después hacer `tests.login('guest1')` e intentar reservar esa casa esperando 42501. Así el rol, el `guest_id` y el `status` son válidos, y solo la cláusula R-05 puede rechazar la reserva. Comprobar que el test falla si se quita esa cláusula.

2. [R-06 / seguridad: status en el insert] supabase/tests/10_rls_and_rules.sql:504-508 — El test "R-06: no se crea una reserva con status cancelled" da un falso positivo. Si se borra `and status = 'confirmed'` de la política (20261202120200_rls_policies.sql:194), el test sigue pasando. El insert también envía `cancelled_at = now()`, y lo rechaza la cláusula `cancelled_at is null`, no la de `status`.
   Corrección: quitar `cancelled_at` de ese insert (`... guests, status) values (..., 1, 'cancelled')`) y mantener el 42501 esperado. El RLS se evalúa antes que los CHECK: con la cláusula de `status` el resultado es 42501, y sin ella sería 23514 (bookings_cancellation_consistent), así que el test detectaría que falta.

Reglas verificadas (implementación en BD + test que detecta la mutación):
R-01 ✔ (insert solapado → 23P01; también falla al quitar el EXCLUDE o su WHERE) · R-02 ✔ · R-03 ✔ · R-04 ✔ · R-05 ✔ implementada / ✘ sin test discriminante (fallo 1) · R-06 ✔ (el rol se comprueba bien; el test de `status` falla, fallo 2) · C-01 ✔ · C-02 ✔ · C-03 ✔ · C-04 ✔ · C-05 ✔ · V-01 ✔ (incluido el límite check_out = hoy) · V-02 ✔ · V-03 ✔ · H-01 ✔ · H-02 ✔ · rol inmutable ✔ · trigger de auth.users ✔ · D-05 ✔ (RLS y políticas en las 5 tablas).

Seguridad: sin fallos.
- Las dos funciones SECURITY DEFINER (`handle_new_user` y `cancel_booking`) tienen `search_path = ''` y nombres cualificados.
- `cancel_booking` tiene revocado el permiso para PUBLIC y anon y concedido a authenticated. La mutación que se lo concede a anon se detecta.
- No hay UPDATE ni DELETE posibles en bookings ni en reviews (42501).
- `total_price` se recalcula siempre; `status` y `cancelled_*` se rechazan en el insert.
- `house_id` y `guest_id` de reviews salen de la reserva, y además lo garantiza la FK compuesta.
- No hay ninguna política que deje ver reservas ajenas. anon no tiene SELECT sobre bookings ni EXECUTE sobre funciones.

Compatibilidad con Supabase: correcta.
- No hay metacomandos de psql y los stubs no forman parte de las migraciones.
- `btree_gist` se instala en `extensions`.
- Un trigger y una FK sobre `auth.users` están permitidos, y no se modifica ninguna tabla de `auth`.
- El INSERT en `storage.buckets` está permitido para postgres.
- Los bloques `begin`/`commit` funcionan en el SQL Editor.

Alcance: sin seed, sin cambios en `src/`, sin políticas de Storage y sin función de disponibilidad. Solo cambia `package.json` (el script `test:db`).

Decisiones de Develop: ninguna contradice la SPEC ni las DIRECTRICES. R-02 con trigger en lugar de CHECK está bien justificado. Hay que anotarlo en Decisiones de PROGRESS.md.

Observaciones que no bloquean (para decidir con el usuario):
a) Con la decisión 7, crear usuarios desde el Dashboard de Supabase ("Add user"/invitar, sin metadatos) dará "Database error creating new user". En T04 los usuarios de prueba hay que crearlos con `user_metadata` {role, full_name}.
b) En T05, el rol debe leerse de `public.profiles` y nunca de `user_metadata`/JWT: el usuario puede editar `user_metadata` con `auth.updateUser`.
c) `profiles` se puede leer públicamente entera, así que anon puede listar el nombre y el rol de todos los usuarios. Es el patrón habitual de Supabase y la SPEC no lo prohíbe, pero hay que confirmar si es aceptable.
d) "Hoy" se calcula con la zona horaria de la sesión (UTC en Supabase). Entre las 00:00 y las 01:00/02:00, hora de Madrid, R-02, C-02 y V-01 usan todavía la fecha UTC del día anterior.
e) El cliente puede fijar `created_at` en sus inserts de bookings y reviews. No lo prohíbe ninguna regla.
```

## Iteración 2 — PASS

Incluye, además de las correcciones, la decisión del usuario de calcular "hoy" en Europe/Madrid (`public.today_madrid()`).

```
VEREDICTO: PASS
Tarea: T03 — Esquema + RLS + restricciones (iteración 2)
Checks: lint ✔ typecheck ✔ test ✔ (17) build ✔ · `npm run test:db` ✔ dos veces (133 comprobaciones en cada una). `docker ps -a` no muestra contenedores `alqueria-*`.
Reglas verificadas: R-01 ✔ R-02 ✔ R-03 ✔ R-04 ✔ R-05 ✔ R-06 ✔ C-01 ✔ C-02 ✔ C-03 ✔ C-04 ✔ C-05 ✔ V-01 ✔ V-02 ✔ V-03 ✔ H-01 ✔ H-02 ✔ · rol inmutable ✔ · trigger de auth.users ✔ · D-05 ✔

Los dos fallos de la iteración 1 están corregidos. Repetí las mutaciones en copias temporales del scratchpad, ya borradas, sin tocar el repo:
- [R-05] Al quitar la cláusula `not exists (... h.host_id = auth.uid())`, falla el test "R-05: nadie reserva una casa propia (aunque tenga rol guest)". El test es discriminante.
- [R-06] Al quitar `status = 'confirmed'`, se obtiene 23514 donde el test espera 42501, y el test falla. El test es discriminante.

Cambio a Europe/Madrid (decisión del usuario):
- Es correcto. `public.today_madrid()` es sql, stable, con `set search_path = ''` y `pg_catalog.now()` cualificado. La usan el trigger de R-02, `cancel_booking` (C-02) y la política de V-01; en la política va dentro de `(select ...)`, así que se evalúa una sola vez. En las migraciones ya no queda `current_date`; solo aparece en un comentario.
- Es seguro. Solo devuelve una fecha y no lee ninguna tabla, así que exponerla a anon no filtra datos. Si se quita su `search_path`, falla el test de catálogo de search_path.
- Las mutaciones que devuelven R-02, C-02 o V-01 a `current_date` las detecta primero el test de catálogo nuevo. Como ese test se puede esquivar escribiendo `now()::date`, repetí cada mutación con `now()::date` para comprobar los tests de comportamiento:
  - Rama Kiritimati (la de la hora real de la ejecución, 19:56 CET): R-02, C-02 y V-01 fallan en la sección de Madrid.
  - Rama GMT-12: la forcé desplazando +5 h el "hoy" de Madrid en la copia y fijando `PGTZ=Pacific/Kiritimati` para que las secciones anteriores no distinguieran las fechas. R-02, C-02 y V-01 también fallan en la sección de Madrid. Sin mutación, la copia desplazada pasa los 133 tests.
  - Si `today_madrid()` usa la fecha de la sesión, falla la comprobación de que la sesión tiene otra fecha.
- Los tests no son frágiles con la hora. GMT-12 tiene otra fecha cuando en Madrid son antes de las 13:00 (CET) o de las 14:00 (CEST), y Kiritimati cuando son las 11:00 (CET) o las 12:00 (CEST) o más tarde, así que en cualquier momento al menos una de las dos difiere. Además, `now()` queda fijado al empezar la transacción, de modo que no hay carreras al pasar la medianoche, y `set_config(..., true)` es local a la transacción.

Regresiones: ninguna. Repetí la batería completa de 33 mutaciones (R-01..R-06, C-01..C-05, cancelar como anon, V-01..V-03, el trigger de reviews, el registro, el rol, H-01 y H-02, la visibilidad de reservas, house_photos, RLS, la actualización de perfiles y el borrado de casas, y el search_path de today_madrid). Todas hacen fallar algún test.

Archivos revisados:
- supabase/migrations/20261202120000_schema.sql
- supabase/migrations/20261202120100_functions_triggers.sql
- supabase/migrations/20261202120200_rls_policies.sql
- supabase/tests/10_rls_and_rules.sql

Siguen pendientes las observaciones de la iteración 1 que no bloquean; la (d), la zona horaria, ya está resuelta:
a) Si se crea un usuario sin metadatos desde el Dashboard, el alta falla. En T04 hay que pasar `user_metadata` con role y full_name.
b) En T05, el rol debe leerse de `public.profiles` y nunca de `user_metadata`.
c) anon puede leer `profiles` entera (nombre y rol de todos los usuarios). Hay que confirmarlo con el usuario.
e) El cliente puede fijar `created_at` en sus inserts.
```
