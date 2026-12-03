# T16 — Pulido final y entrega

## Iteración 1 — FAIL
VEREDICTO: FAIL
Tarea: T16 — Pulido final y entrega

Checks: lint ✔ typecheck ✔ test ✔ (77 archivos, 1099 tests) build ✔ (sin warnings; `/` sigue siendo ◐ Partial Prerender) test:db ✔ (410 comprobaciones). `npm ci --dry-run` ✔ (el lock con `engines` es coherente). Sin contenedores `alqueria-*` residuales.

Hay un solo fallo. Todo lo demás cumple.

1. [Deuda T16 / criterio «not-found de la ficha con título «Casa no encontrada | Alquería»»] src/app/casas/[id]/not-found.tsx:5-7 (y src/app/casas/[id]/page.tsx:14-20) — El `metadata` exportado en el not-found no se aplica en la respuesta real, así que la deuda no queda resuelta.
   - Comprobado con `next start` de la build y `curl http://localhost:3917/casas/abc`.
   - Devuelve HTTP 200 con un único `<title>Casa | Alquería</title>`. Ese título sale de `generateMetadata` de `page.tsx`, que usa `buildPageTitle("Casa")` en el caso `not_found`.
   - «Casa no encontrada | Alquería» no aparece en ningún punto del HTML ni del payload RSC.
   - El único test (`src/app/not-found.test.tsx`) comprueba solo el objeto `metadata` exportado, no lo que se sirve, así que el fallo no se detecta.
   - La parte del `<main>` sí funciona: el payload lleva el `<main>` dentro del `notFound` y la página solo tiene un `<main>`.
   Corrección: en `generateMetadata` de `page.tsx`, devolver `buildPageTitle("Casa no encontrada")` cuando `loadHouse(id).status === "not_found"` (los ids con formato inválido ya caen ahí), y dejar «Casa» solo para `error`. Añadir un test de esa rama (por ejemplo, mockeando `loadHouse`, o extrayendo la elección del título a una función pura con test). Después, volver a comprobar con `curl` que el `<title>` de `/casas/abc` es «Casa no encontrada | Alquería». Si se prefiere descartar el título, hay que quitar el `metadata` muerto del not-found y anotar el motivo (con 200 en el shell no se aplica).

Verificado y correcto

README (criterio 1)
- No queda «_Pendiente_» (grep) y todos los enlaces internos existen: `.claude/agents/*`, `CLAUDE.md`, `docs/*`, `LICENSE`, `supabase/seed/photos/CREDITS.md` y el ancla `#usuarios-de-prueba`.
- Cifras contra `docs/reviews/*.md`:
  - 17 tareas ✔ y 22 iteraciones en las 16 revisadas ✔ (T01–T05 y T14 con 2 cada una = 12, T06–T13 = 8, T15 = 1, T17 = 1).
  - 5 FAIL (T01, T03, T04, T05, T14) ✔.
  - 10 tareas pasaron a la primera, 5 necesitaron una segunda iteración tras un FAIL, y T02 tiene dos PASS (código y despliegue) ✔.
  - El fallo de T02 en el despliegue (variable mal nombrada y de tipo Secret, sin cambios de código) ✔.
- Los 7 tipos de fallo son ciertos y cada enlace apunta al informe correcto:
  - T03: 34 mutaciones, falsos positivos de R-05 (lo provocaba R-06) y de `status` (lo provocaba `cancelled_at`), 120 tests en verde ✔.
  - T05: open redirect con `/.//evil.com`, test de UPDATE debilitado por P-01 y GRANT USAGE innecesario con comentario falso ✔.
  - T01: commitlint laxo con letras acentuadas ✔.
  - T14: seis mutaciones sobrevivientes, ancla `^` y bucket vacío ✔.
  - T14: objetos huérfanos (fallos 2 y 3) ✔.
  - T04: línea en blanco que parte la tabla ✔.
- «Con más tiempo» y «Aprendizajes»: no encuentro afirmaciones falsas.
  - Cotejado con PROGRESS: `service_role` sin privilegios sobre `public` en producción y los stubs de `test:db`; MCP en solo lectura; P-01 ampliada con la migración de T10; T17 y las fechas encadenadas añadidas tras un comentario externo.
  - También coinciden el límite de 10 fotos solo en la app (`MAX_PHOTOS_PER_HOUSE` y ninguna restricción en la BD), la ventana de 1000 filas de estadísticas (`isComplete` en `src/lib/stats/queries.ts`), la ausencia de `.github` y las 12 reservas y 4 valoraciones de `demo-history.sql`.
  - «`test:db` lo ejecuta dos veces» es defensible: `80_demo_history.sql` ejecuta el script en las secciones 2 y 3 para probar la idempotencia, además de los casos de fallo.
- Tablas: las 8 migraciones del README coinciden con `supabase/migrations/`, y las descripciones de las tres nuevas coinciden con sus cabeceras (bucket de 2 MB y `image/webp`). Las 13 rutas coinciden con la build y con `src/app`. La estructura de directorios existe (`src/components/*`, `src/lib/*`, `src/lib/supabase`). Las orden de recorte y las referencias a T17, T14, T15 y T13 coinciden con SPEC.
- Usuarios de prueba documentados sin contraseñas. No hay secretos en los archivos versionados: el único match del grep es un hash `integrity` de `package-lock.json`. Solo está versionado `.env.example`.
- Los comandos de scripts del README existen en `package.json`.

Deuda y seguridad
- (1) `next` de `/registro` y `houseFilter`: sin open redirect ni inyección.
  - En vivo: `/registro?next=//evil.com` y `/registro?next=/.//evil.com` dan `value=""`; `?next=%2Fcasas%2Fabc` da `/casas/abc`.
  - `hostCancelledNoticePath` construye la URL con `URLSearchParams` y solo acepta UUID (`z.guid()`).
  - Mutaciones en una copia del scratchpad (el repo no se ha tocado):

| Mutación | Resultado |
|---|---|
| Quitar la comprobación posterior a normalizar | 29 tests caen |
| Quitar el rechazo de `\` | 1 cae |
| Quitar el rechazo de `//` | 29 caen |
| `houseFilter` sin validar | 2 caen |
| `signUpPathFor` sin `safeRedirectPath` | 8 caen |
| Quitar el chequeo de rol del seed | 2 caen |
| `thumbValueText` sin el valor del campo | 1 cae |
| Desconectar `reconcileCheckOut` del wiring | 3 caen |

  - El test de cableado de `DateRangeFields` (mock de `useState`) no es tautológico: usa `reconcileCheckOut` real y falla al desconectarlo.
  - Sobreviven tres mutaciones, y no las cuento como fallo (ver observaciones).
- (2) `await connection()`: `/` responde 200 y sigue siendo ◐. `/?min_price=20&max_price=100` responde 200. El build no avisa de `new Date()`. `/noexiste` responde 404 con título «Página no encontrada | Alquería». `/anfitrion` redirige 307 a `/login?next=…`.
- (3) `engines` en `package.json` y en el lock: `npm ci --dry-run` pasa.
- (4) El seed: `seed.mts` solo se ejecuta con `npm run seed`, y los tests importan únicamente `schema.mts` y `verify.mts` (sin I/O). `findExistingRoleConflict` se ejecuta antes de `updateUserById`, y el seed crea los usuarios con `user_metadata.role`, así que los usuarios reales de producción no entran en conflicto. No se ha tocado producción desde esta revisión (no tengo MCP en esta sesión). `check.mts` solo avisa de casas ajenas, usa `console.info` y ya usaba `console`, como el resto de scripts.
- (7) `month-selector`: etiqueta «Mes (AAAA-MM)» y se quitan `pattern` y `placeholder`. Es válido y el formato queda indicado en la etiqueta.
- `SuccessNotice` (5 consumidores), `formatCount` en desgloses, `formatStayDate` en `MAX_NIGHTS`, la etiqueta R-06 en `30_booking_flow.sql` (coherente con el test que cae por R-06 y con el aislamiento de R-05 en `10_rls_and_rules.sql`) y `starShare(2,3)===67` están correctos.
- Alcance: sin dependencias nuevas, sin migraciones nuevas y sin cambios en SPEC, DIRECTRICES ni reviews. El único cambio en `docs/` es `docs/PROGRESS.md` (`T16 ⏳ → 🔄`), que es del Orquestador. No se hizo el 404 HTTP real, ni el calendario con días bloqueados, ni el cancelar sin JS, y esos puntos están documentados como descartados en el README.

Observaciones no bloqueantes
- `signUp` (`src/lib/auth/actions.ts`) y `registro/page.tsx`: la orquestación del `next` no está cubierta. Sustituir `resolvePostLoginPath(parsed.data.next, …)` por `redirect(String(next))`, o ignorar `next` en la page, no hace fallar ningún test. La lógica de seguridad (`safeRedirectPath`, `resolvePostLoginPath`, `signUpPathFor`, `signUpSchema`) sí está probada. Es la misma convención que `signIn`, cuya acción tampoco tiene test, así que no lo marco como fallo. Si se quiere blindar, extraer la decisión a una función pura.
- `src/app/not-found.tsx` (404 general en castellano) y su test son un añadido pequeño que no figuraba literalmente en la deuda. Es coherente con el pulido, pero conviene que el Orquestador lo registre.
- Dejé un servidor `next start` en el puerto 3917 que no pude detener (me denegaron `pkill`). Conviene matarlo (`pgrep -fa "next start"`).

## Iteración 2 — PASS
VEREDICTO: PASS
Tarea: T16 — Pulido final y entrega (iteración 2)
Checks (ejecutados por mí): lint ✔ (--max-warnings=0) typecheck ✔ test ✔ (78 ficheros, 1102 tests) build ✔

El único fallo de la iteración 1 está corregido y el árbol de trabajo no tiene cambios fuera de ese alcance.

**Verificaciones**
- **Título real con `curl`:** probé `next start` en el puerto 3917.
  - `/casas/abc` responde 200 con `<title>Casa no encontrada | Alquería</title>`.
  - `/casas/00000000-0000-4000-8000-000000000000` responde igual.
  - `/` mantiene `<title>Alquería</title>`.
  - No probé el título de una casa existente con `curl`; está cubierto solo por el test unitario de `houseTitle` y la mutación M3.
  - Paré el servidor matando los PID 53800, 53813 y 53814. Comprobé después que no queda ningún proceso `next` ni nada escuchando en el 3917.
- **`error` no se anuncia como "no encontrada":** `houseTitle` en `src/lib/houses/page-title.ts` devuelve «Casa | Alquería» para `error` y «Casa no encontrada | Alquería» solo para `not_found`. El switch es exhaustivo sobre `HouseDetailResult`. `generateMetadata` en `src/app/casas/[id]/page.tsx` lo usa. El cuerpo de la página no cambió, así que el tratamiento del error en pantalla es el mismo que en la iteración 1.
- **El test nuevo no es tautológico:** hice las mutaciones en una copia de `src/lib` en el scratchpad, no en el repo. Sin mutar pasan 3 de 3, y cada una de estas mutaciones hace fallar un test:
  - M1 (`error` → «Casa no encontrada»): falla "fallo de lectura…".
  - M2 (`not_found` → «Casa»): falla "id inexistente o inválido…".
  - M3 (`ok` → título fijo): falla "con la casa, usa su título".
- **Metadata muerto retirado:** `src/app/casas/[id]/not-found.tsx` conserva el `<main>`, el `<h1>` «Casa no encontrada» y el enlace a `/`. En `src/app/not-found.test.tsx` solo se quitó la aserción sobre el metadata eliminado; el resto del test sigue ejerciendo el `<main>`, el `<h1>` y el enlace.
- **Sin regresiones:**
  - `git diff HEAD` toca solo tres ficheros de `src` (`not-found.tsx`, `page.tsx` y `not-found.test.tsx` de `src/app`) más dos ficheros nuevos en `src/lib/houses` (`page-title.ts` y su test).
  - No cambian `README.md`, `package.json`, `package-lock.json`, `docs/`, `supabase/` ni nada relacionado con `houseFilter`.
  - `next` sigue fijado en 16.4.6, como ya se había dado por bueno.
