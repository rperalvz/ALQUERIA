# T05 — Auth con roles

## Iteración 1 — FAIL

```
VEREDICTO: FAIL
Tarea: T05 — Auth con roles + P-01
Checks: lint ✔ typecheck ✔ test ✔ (151) build ✔ test:db ✔ (155)
Reglas verificadas: P-01 ✔ (la implementación cumple, pero hay huecos en los tests: puntos 2 y 3) · roles de SPEC §2 ✔ · URL de vuelta ✘ (punto 1) · D-01 ✔ D-02 ✔ D-03 ✘ (punto 1) D-04 ✔ D-05 ✘ (punto 3) D-06 ✔ D-07 ✔ D-08 ✔

1. [Criterio "URL de vuelta protegida contra open redirect" / D-03] src/lib/auth/access.ts:99-108 — `safeRedirectPath` hace las comprobaciones de seguridad (que no empiece por `//`, etc.) ANTES de normalizar con `new URL`, y devuelve el pathname normalizado sin volver a comprobarlo. Con segmentos de punto el resultado es una URL de protocolo relativo:
   - `"/.//evil.com"`, `"/..//evil.com"`, `"/a/..//evil.com"`, `"/%2e//evil.com"` y `"/%2E%2E//evil.com"` devuelven `"//evil.com"`.
   - `resolvePostLoginPath("/.//evil.com", role)` devuelve `"//evil.com"`: el pathname interno que calcula es `/`, así que se trata como ruta pública y se permite.
   - Lo he comprobado con `next start`: `GET /login?next=/.//evil.com` genera `<input name="next" value="//evil.com">`.
   Hoy el flujo normal no es explotable por casualidad: `signIn` pasa ese valor otra vez por `safeRedirectPath`, que en la segunda pasada sí rechaza `//`. Pero la función que garantiza la protección devuelve una URL externa, y cualquiera que llame a `resolvePostLoginPath` con el valor en bruto queda expuesto (T08 lo hará para volver tras el login).
   Corrección: tras normalizar, rechazar el resultado si `url.pathname` empieza por `//`, o si `${pathname}${search}${hash}` no vuelve a pasar las mismas reglas. Añadir en src/lib/auth/access.test.ts casos con `"/.//evil.com"`, `"/..//evil.com"` y `"/%2e%2e//evil.com"` para `safeRedirectPath` (esperando `null`), `resolvePostLoginPath` (esperando el panel del rol) y `loginPathFor` (esperando `/login`).

2. [T03 "solo se edita el nombre propio" / test:db] supabase/tests/10_rls_and_rules.sql:277-285 — Con P-01 el test ya no detecta si la política de UPDATE de profiles está rota. Mutación: cambiar en 20261202120200_rls_policies.sql la política "profiles: cada usuario actualiza solo su perfil" a `using (true) with check (true)`; la mutación SOBREVIVE y test:db da 155/155 en verde. Motivo: el UPDATE del test lleva `WHERE id = host1`, así que Postgres aplica también la nueva política de SELECT ("lee su propio perfil"), que ya bloquea la fila. Sin embargo, un `UPDATE public.profiles SET full_name = 'X'` sin WHERE no aplica las políticas de SELECT, y con la mutación renombraría a todos los usuarios. Antes de P-01 este mismo test sí mataba la mutación, así que el cambio debilita lo que probaba T03. Leer el perfil ajeno como sistema es correcto, pero no basta.
   Corrección: añadir una comprobación con UPDATE sin WHERE. Como usuario sin casas ni valoraciones (p. ej. guest3, para no romper aserciones posteriores que dependen de los nombres): `tests.lives($$update public.profiles set full_name = 'Hackeado'$$, …)`; después `tests.logout()` y `tests.ok(<nombre de host1> = 'Hugo Host', …)`. Lo he probado en una copia: pasa con el código actual y falla con la mutación.

3. [D-05 privilegios mínimos / comentario incorrecto] supabase/migrations/20261202130000_profiles_privacy.sql:65-67 — El comentario dice: "USAGE es necesario para que la vista security_invoker pueda llamar a la función". Es falso. Mutación: quitar `grant usage on schema private to anon, authenticated;`; la mutación SOBREVIVE y todos los tests siguen en verde, incluidos "anon obtiene el nombre del anfitrión" y "…del autor". La vista referencia la función por OID, así que al ejecutarla solo se comprueba EXECUTE, no USAGE del esquema. El GRANT da a anon y authenticated acceso al esquema `private` sin necesidad. Eso amplía la superficie para futuras funciones de ese esquema, que por defecto reciben EXECUTE para PUBLIC.
   Corrección: eliminar el GRANT USAGE y corregir el comentario. Añadir en test:db `not has_schema_privilege('anon', 'private', 'usage') and not has_schema_privilege('authenticated', 'private', 'usage')` y mantener los tests de lectura de profile_names como anon y authenticated.

Mutaciones SQL (copias temporales en el scratchpad, ya borradas). La 14ª ejecución, la de la política de UPDATE de T03, es la que sobrevive (punto 2).
Matadas (12 de 13 sobre la migración de P-01):
- quitar `drop policy "profiles: lectura pública"`
- quitar `revoke select … from anon`
- cambiar la política propia a `using (true)`
- quitar la cláusula de casas
- quitar la cláusula de valoraciones
- quitar los dos filtros
- quitar `security_invoker`
- quitar `search_path = ''`
- cambiar la función a `security invoker`
- quitar `revoke all on profile_names`
- quitar `grant select on profile_names`
- añadir `role` a la vista
Supervivientes:
- quitar `grant usage on schema private` (punto 3)
- política de UPDATE de T03 a `true` (punto 2)

Lo que sí está bien:
- Migración: está envuelta en una transacción y no tiene metacomandos. Encaja con producción, consultada por MCP en solo lectura: la política "profiles: lectura pública" existe con ese nombre y el esquema `private` no existe aún.
- Políticas de T03: todas las que leen profiles (houses, house_photos, bookings) leen solo el perfil propio, y los tests de P-01 + H-01/R-06 lo cubren.
- El otro cambio de T03 ("anon no lee la tabla profiles", que espera 42501) es correcto.
- Rol y sesión:
  - El rol se lee siempre de `public.profiles` mediante `fetchOwnProfile`.
  - La identidad sale de `getClaims()`, nunca de `getSession()`.
  - `signUp` envía `role` y `full_name` en `options.data` tras validarlos con zod.
  - El login da el mismo mensaje para un email que no existe y para una contraseña incorrecta.
- Acceso por rol (comprobado contra producción con los usuarios de prueba):
  - Un visitante en `/anfitrion` o `/mis-reservas/x?a=1` recibe un 307 a `/login?next=…` codificado.
  - guest en `/anfitrion` y host en `/mis-reservas` reciben "Error 403" y el HTML no contiene el contenido protegido ("Hola,", "Próximamente", el h1).
  - Cada rol ve su propio panel.
  - Los shells estáticos de la build no contienen contenido protegido.
- Server first: `"use client"` solo está en login-form, signup-form, logout-button y error.tsx (que lo exige Next). `error.tsx` usa `retry`, que es la API documentada de Next 16.4.

Observaciones no bloqueantes:
- Responder al rol equivocado con un aviso "Error 403" y HTTP 200 es aceptable: SPEC no exige un código HTTP, el contenido nunca se envía (comprobado) y las páginas llevan `robots: noindex`.
- `private.visible_profile_names()` no se puede integrar en la consulta (es SECURITY DEFINER), así que cada consulta a `profile_names` recorre todos los perfiles. Va bien con este volumen; conviene revisarlo cuando P-01 deje de ser provisional.
- El límite de 72 de la contraseña se cuenta en caracteres, pero bcrypt limita a 72 bytes. Con caracteres multibyte Supabase podría rechazarla, y el usuario vería el mensaje genérico. Se podría usar un `refine` por bytes.
- Un `next` de más de 2048 caracteres hace que `signIn` devuelva "Revisa los campos marcados." sin ningún campo marcado. Sería mejor ignorar el `next` inválido en lugar de fallar.

No he modificado ningún archivo del repo. Un archivo de prueba temporal en src/lib/auth/ se creó y se borró enseguida; `git status` está igual que al empezar. El servidor local que levanté está parado.
```

## Iteración 2 — PASS

```
VEREDICTO: PASS
Tarea: T05 — Auth con roles + P-01 (iteración 2)
Checks: lint ✔ typecheck ✔ test ✔ (174) build ✔ test:db ✔ (158)
Reglas verificadas: P-01 ✔ · URL de vuelta protegida contra open redirect ✔ · T03 "solo se edita el nombre propio" ✔ · D-01 ✔ D-02 ✔ D-03 ✔ D-04 ✔ D-05 ✔ D-06 ✔ D-07 ✔ D-08 ✔

Los tres fallos de la iteración 1 están corregidos:

1. Open redirect (src/lib/auth/access.ts).
   - `safeRedirectPath` aplica `looksLikeInternalPath` antes y después de normalizar.
   - Mutación en una copia temporal del código: devolver `normalized` sin la comprobación final. Fallan 22 tests de access.test.ts (safeRedirectPath, loginPathFor y resolvePostLoginPath con `DOT_SEGMENT_ATTACKS`). Mutación matada.
   - Probé más variantes contra el código corregido: `/%2e%2e/%2fevil.com`, `/x/..%2f/evil.com`, `/%2F/evil.com`, `/..%5C/evil.com`, `/.%2F%2Fevil.com` y `/a/b/../..//evil.com`. O se rechazan o se quedan en rutas internas con una sola `/` inicial y los caracteres codificados, que son del mismo origen.
   - `resolvePostLoginPath` sigue aplicando la decisión por rol sobre la ruta normalizada. Por ejemplo, `/./anfitrion` lleva a un guest a `/mis-reservas`.
   - Con `next start` en local: `/login?next=/.//evil.com` y `?next=/%2e%2e//evil.com` dan `value=""`, y `?next=/anfitrion` se conserva. Un visitante en `/anfitrion` sigue recibiendo un 307 a `/login?next=%2Fanfitrion`.

2. UPDATE sin WHERE (supabase/tests/10_rls_and_rules.sql:1082-1096).
   - Mutación: dejar la política de UPDATE de T03 en `using (true) with check (true)`. Matada en "...pero solo cambia el perfil propio (la política de UPDATE protege los ajenos)".
   - La aserción se ejecuta como guest3, y las comprobaciones posteriores no dependen del nombre de guest3. No rompe nada.

3. USAGE sobre `private` (supabase/migrations/20261202130000_profiles_privacy.sql:65-70).
   - El GRANT innecesario se ha quitado y el comentario ya es correcto.
   - Mutaciones: volver a añadir `grant usage on schema private to anon, authenticated` y sustituir el revoke por `grant usage on schema private to public`. Las dos quedan matadas por "P-01: anon y authenticated no tienen USAGE ni CREATE sobre el esquema private".
   - anon y authenticated siguen leyendo `profile_names` sin USAGE: los tests de lectura del nombre del anfitrión y del autor siguen en verde.

Los dos cambios extra de src/lib/auth/schemas.ts son correctos:
- `next: z.string().max(2048).optional().catch(undefined)`: un `next` demasiado largo o que no es texto se ignora en vez de bloquear el login. Es seguro porque `resolvePostLoginPath` sigue decidiendo la redirección. Hay tests para los dos casos.
- El límite de 72 bytes UTF-8 de la contraseña de registro, vía `utf8Length` + `refine`, está bien planteado. La condición `length > 72 || bytes <= 72` evita mostrar dos mensajes a la vez. También cubre emojis, que en JS cuentan como 2 caracteres y ocupan 4 bytes. Tests en el límite: 36 "ñ" (72 bytes) se aceptan y 37 se rechazan con el mensaje propio.

Nada más de lo verificado en la iteración 1 está afectado por este diff. Lo no modificado no lo he repetido: páginas, RoleGate, proxy, actions, el 403 sin enviar contenido protegido y el resto de mutaciones de P-01.

Observaciones no bloqueantes (para más adelante):
- La contraseña del login sigue limitada a 72 caracteres, no a 72 bytes. No tiene impacto porque no puede existir una cuenta con una contraseña más larga.
- `profile_names` recorre todos los perfiles en cada consulta. Va bien con este volumen; conviene revisarlo cuando P-01 deje de ser provisional.
- Recordatorio: la migración 20261202130000_profiles_privacy.sql aún no está aplicada en producción. El usuario debe aplicarla en el SQL Editor.

No he modificado el repo: `git status` muestra solo los 6 archivos de Develop. Las copias temporales del scratchpad están borradas y el servidor local que levanté (puerto 3458) está parado. Había otro `next-server` lanzado hace horas (PID 111935) que no es mío y no lo he tocado.
```
