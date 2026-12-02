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
