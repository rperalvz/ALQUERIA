# PROGRESS

Estado del desarrollo. Lo mantiene el **Orquestador**: se actualiza en el mismo commit que cierra cada tarea.

**Tarea actual:** T14 — *(Opcional)* Subida de fotos

## Tareas

Estados: ⏳ Pendiente · 🔄 En curso · ✅ PASS · ⛔ Bloqueada · ✂️ Recortada

| # | Tarea | Estado | Iteraciones | Revisión |
|---|---|---|---|---|
| T01 | Setup: Next.js + TS + Tailwind + ESLint + Vitest + Husky/commitlint | ✅ PASS | 2 | [T01-setup](reviews/T01-setup.md) |
| T02 | Supabase + primer despliegue en Vercel | ✅ PASS | 2 | [T02-supabase-vercel](reviews/T02-supabase-vercel.md) |
| T03 | Esquema + RLS + restricciones | ✅ PASS | 2 | [T03-esquema-rls](reviews/T03-esquema-rls.md) |
| T04 | Seed: casas, fotos, usuarios de prueba | ✅ PASS | 2 | [T04-seed](reviews/T04-seed.md) |
| T05 | Auth con roles | ✅ PASS | 2 | [T05-auth-roles](reviews/T05-auth-roles.md) |
| T06 | Catálogo + filtros | ✅ PASS | 1 | [T06-catalogo-filtros](reviews/T06-catalogo-filtros.md) |
| T07 | Ficha de casa | ✅ PASS | 1 | [T07-ficha-casa](reviews/T07-ficha-casa.md) |
| T08 | Reservar | ✅ PASS | 1 | [T08-reservar](reviews/T08-reservar.md) |
| T09 | Mis reservas + cancelar (guest) | ✅ PASS | 1 | [T09-mis-reservas-cancelar](reviews/T09-mis-reservas-cancelar.md) |
| T10 | Panel host: reservas + cancelar | ✅ PASS | 1 | [T10-panel-host](reviews/T10-panel-host.md) |
| T11 | Publicar casa | ✅ PASS | 1 | [T11-publicar-casa](reviews/T11-publicar-casa.md) |
| T12 | Valorar estancia | ✅ PASS | 1 | [T12-valorar-estancia](reviews/T12-valorar-estancia.md) |
| T13 | Estadísticas | ✅ PASS | 1 | [T13-estadisticas](reviews/T13-estadisticas.md) |
| T14 | *(Opcional)* Subida de fotos | ⏳ Pendiente | — | — |
| T15 | *(Opcional)* Editar casa | ⏳ Pendiente | — | — |
| T17 | *(Opcional)* Filtro de precio con rango e histograma | ⏳ Pendiente | — | — |
| T16 | Pulido final y entrega | ⏳ Pendiente | — | — |

## Modelos por tarea (consumo)

Objetivo: reducir consumo y agilizar, reservando Opus para las tareas con reglas de negocio críticas (decisión del usuario, 2026-12-02).

| Tareas | Develop y Testing | Cómo |
|---|---|---|
| T05 | Opus | Ya en marcha con Opus; no se cambia |
| T06, T07, T11, T14, T15, T16, T17 | Sonnet | `model: sonnet` en `.claude/agents/develop.md` y `testing.md` |
| T08, T09, T10, T12, T13 | Opus | Parámetro `model: "opus"` al lanzar cada agente (el frontmatter se queda en Sonnet) |

Pasos al cerrar T05 (antes de T06):
1. El Orquestador cambia `model: inherit` → `model: sonnet` en los dos agentes y lo commitea.
2. El usuario hace `/clear` y abre la nueva sesión del Orquestador con Sonnet (`/model sonnet`).

Las pruebas de mutación de Testing (las más caras) se reservan para tareas que crean o modifican SQL (ver `.claude/agents/testing.md`).

## Decisiones

<!-- Formato: AAAA-MM-DD — decisión y motivo -->
- 2026-12-02 — Stack: Next.js + Supabase + Vercel. Tema: reservas de casas rurales.
- 2026-12-02 — Seguimiento en archivos del repo (SPEC/PROGRESS/reviews) en lugar de issues de GitHub.
- 2026-12-02 — T01: commitlint usa una regla propia `subject-lowercase-start` (en lugar de `subject-case`) para exigir descripción en minúscula admitiendo un id de tarea delante (`fix(review-2): T08 ...`).
- 2026-12-02 — T01: se mantienen `cacheComponents` y `partialPrefetching` de la plantilla de Next 16.4. En T02/T05, el acceso a `cookies()` (Supabase SSR) deberá ir dentro de `<Suspense>`.
- 2026-12-02 — T01: `AGENTS.md` (generado por Next y reescrito por `next dev`) se versiona para no dejar el árbol sucio.
- 2026-12-02 — Commits sin atribución a Claude (sin `Co-Authored-By`), por decisión del usuario; aplicado como política gestionada del equipo.
- 2026-12-02 — T02: despliegue vía GitHub + importación en el panel de Vercel (decisión del usuario).
- 2026-12-02 — T02: si faltan las variables de Supabase, el proxy lanza `EnvError` y todas las rutas dan 500 (fallo rápido, D-07). Las `NEXT_PUBLIC_*` se fijan en el build: definirlas en Vercel antes de desplegar.
- 2026-12-02 — T02: producción en https://alqueria-woad.vercel.app. En Vercel, las variables `NEXT_PUBLIC_*` van como tipo Config (no Secret) y la clave se llama `NEXT_PUBLIC_SUPABASE_ANON_KEY` (valor `sb_publishable_…`).
- 2026-12-02 — T03: las migraciones las aplica el usuario a mano en el SQL Editor de Supabase (sin Supabase CLI). Develop las prueba antes en un Postgres local con Docker.
- 2026-12-02 — T03: el "hoy" de las reglas de fechas (R-02, C-02, V-01) se calcula en la zona horaria Europe/Madrid, no en UTC (decisión del usuario). Implementado con `public.today_madrid()`; en la app (T08/T09/T12) el "hoy" de zod también debe ser Europe/Madrid.
- 2026-12-02 — T03: R-02 (`check_in >= hoy`) con trigger BEFORE INSERT en lugar de CHECK, porque `current_date` no es inmutable y rompe dumps/restauraciones.
- 2026-12-02 — T03: privilegios mínimos (`revoke all` + GRANTs explícitos); el rol es inmutable vía GRANT de columna (`update(full_name)`). El registro falla si faltan `role` o `full_name` en `user_metadata`.
- 2026-12-02 — Para T04: los usuarios de prueba deben crearse con `user_metadata` {role, full_name}; "Add user" del Dashboard sin metadatos falla.
- 2026-12-02 — Para T05: el rol se lee de `public.profiles`, nunca de `user_metadata`/JWT (el usuario puede editar sus metadatos). Validar `role` y `full_name` con zod antes de `signUp` (Supabase devuelve un error genérico si falla el trigger).
- 2026-12-02 — T03: las 4 migraciones están aplicadas en el Supabase de producción (SQL Editor) y el código está desplegado en Vercel.
- 2026-12-02 — Perfiles: hoy `anon` puede leer `profiles` entera (nombre y rol de todos). El usuario decide restringirlo en T05 como medida provisional (regla P-01 en SPEC). Se revisará más adelante para dejarlo definitivo.
- 2026-12-02 — Para T04: el seed necesita la clave secreta de Supabase (`sb_secret_…`) en `.env.local` como `SUPABASE_SECRET_KEY` (solo servidor/scripts, nunca `NEXT_PUBLIC_`, no hace falta en Vercel). Develop debe añadirla a `.env.example` vacía. El seed escribe en el Supabase real: confirmar con el usuario quién lo ejecuta antes de lanzarlo.
- 2026-12-02 — T04: el seed lo ejecuta Develop contra el Supabase real (decisión del usuario); debe ser idempotente.
- 2026-12-02 — T04: fotos reales de licencia libre (Unsplash/Pexels), optimizadas a `.webp` y versionadas en el repo con un archivo de créditos (decisión del usuario).
- 2026-12-02 — T04: las contraseñas de los usuarios de prueba van en `.env.local` (`SEED_HOST_PASSWORD`, `SEED_GUEST_PASSWORD`), nunca en el repo (decisión del usuario).
- 2026-12-02 — T04: la descarga automática de fotos (Unsplash/Pexels sin clave de API) fue denegada; el usuario descargó 29 fotos de Pexels (licencia Pexels) a mano y las asignó de forma provisional. Sin autor/URL por foto. Se ajustarán más adelante.
- 2026-12-02 — T04: en producción `service_role` no tiene privilegios sobre las tablas de `public` (42501), a diferencia de los stubs de `test:db`. El seed usa la clave secreta solo para Auth admin y Storage, y escribe `houses`/`house_photos` con la sesión del anfitrión a través de RLS (mínimo privilegio, sin migración). La app y los scripts no deben depender de privilegios de `service_role` sobre `public`.
- 2026-12-02 — T04: seed ejecutado en producción: usuarios `anfitrion@alqueria.test` (host) e `inquilino@alqueria.test` (guest), 9 casas y 19 fotos. Observaciones no bloqueantes de Testing pendientes (ver [T04-seed](reviews/T04-seed.md)): `seed:check` no detecta casas ajenas al seed, comprobar el rol antes de actualizar un usuario existente y añadir `engines` (Node >= 22.18) en `package.json`.
- 2026-12-02 — Acceso a Supabase de producción mediante el MCP oficial en modo solo lectura (`read_only=true`, ámbito local del usuario). Develop y Testing tienen sus herramientas de lectura; las migraciones las sigue aplicando el usuario en el SQL Editor. Confirmado: `service_role` no tiene privilegios sobre `public`.
- 2026-12-02 — T05: confirmación de email desactivada en Supabase (Authentication → Email → "Confirm email" off); el registro inicia sesión al momento (decisión del usuario).
- 2026-12-02 — T05/P-01: `profiles` solo la lee su dueño; los nombres visibles (anfitrión con casas, autor de valoraciones) se leen de la vista `public.profile_names` (id, full_name) sobre `private.visible_profile_names()` (SECURITY DEFINER, esquema no expuesto). Para T06/T07/T12: leer nombres con `profile_names` y `.in("id", ids)`; PostgREST no puede hacer el embed `profiles(full_name)` sobre la vista. Rol equivocado → aviso 403 con HTTP 200 (contenido nunca enviado).
- 2026-12-02 — Migración de P-01 aplicada en producción y verificada: anon recibe 42501 en `profiles`, `profile_names` devuelve solo al anfitrión de prueba, sin USAGE sobre `private`, sin avisos nuevos del linter; `seed:check` OK.
- 2026-12-02 — T06: el nombre de la app es «Alquería» (`SITE_NAME`); «casas rurales» queda solo en `SITE_DESCRIPTION` (decisión del usuario).
- 2026-12-02 — T06: disponibilidad vía `public.unavailable_house_ids(date, date)` (wrapper INVOKER sobre `private.unavailable_house_ids`, SECURITY DEFINER), que devuelve solo ids de casas ocupadas sin exponer `bookings`. Se filtra en la app con `excludeUnavailable`; si el RPC falla se muestra error, nunca un catálogo sin filtrar. Provincia como `<select>` con fallback a texto. Las tarjetas enlazan a `/casas/<id>` (404 hasta T07).
- 2026-12-02 — T06: migración `20261202140000_catalog_availability.sql` aplicada en producción y verificada: ambas funciones existen (la privada SECURITY DEFINER, el wrapper INVOKER, las dos con `search_path` vacío); EXECUTE solo para anon/authenticated (ni PUBLIC ni service_role); sin USAGE sobre `private`; el RPC por REST como anon responde 200 con `p_check_in`/`p_check_out`; `bookings` sigue dando 42501 a anon; el esquema `private` no está expuesto en la API. Avisos del linter sin novedades (solo `cancel_booking` y la protección de contraseñas filtradas, ya existentes).
- 2026-12-02 — T07: ficha pública en `/casas/[id]`; nombres de anfitrión y autores de valoraciones desde `profile_names`. La media/distribución está en `src/lib/reviews/stats.ts` (`computeReviewStats`), para reutilizarla en T13. Sin botón «Reservar» hasta T08.
- 2026-12-02 — Deuda (T16): con `cacheComponents`, `/casas/abc` y los ids inexistentes muestran la UI «Casa no encontrada» con HTTP 200 + `noindex`, no con 404 real (Next 16.4 fija el 200 en el shell prerenderizado). Un 404 HTTP real exige validar/responder en `src/proxy.ts`. No incumple SPEC/DIRECTRICES; se decide en T16 si compensa. Observaciones menores de Testing para T16: envolver `not-found.tsx` en `<main>` y título «Casa no encontrada | Alquería»; test de `starShare(2, 3) === 67`.
- 2026-12-02 — Para T08: traducir SQLSTATE `23P01` (solape) y `23514` (capacidad/fecha) a mensajes comprensibles.
- 2026-12-02 — Feedback externo (aprobado por el usuario): (1) fechas encadenadas para no poder elegir días imposibles (entrada ≥ hoy, salida ≥ entrada + 1) con un componente cliente reutilizable. Va en T08, en el formulario de reserva y en el filtro del catálogo. (2) Filtro de precio con rango mín–máx, deslizador e histograma: nueva tarea opcional T17, antes de T16 y la primera en el orden de recorte. Bloquear en el calendario los días ya reservados queda fuera por ahora: exige un calendario propio y una función que exponga los rangos ocupados.
- 2026-12-02 — T08 (aprobado por el usuario): máximo de 90 noches por reserva (`MAX_NIGHTS`, solo en la app). Evita bloquear una casa durante meses por un error de año y garantiza que el total cabe en `numeric(12,2)`. Si al cambiar la entrada la salida deja de ser válida, la salida se vacía en lugar de ajustarse sola.
- 2026-12-02 — T08: el formulario de reserva está en la ficha (`BookingPanel` en su propio `<Suspense>`). El rol se decide en el servidor y el INSERT solo envía `house_id`, `check_in`, `check_out` y `guests`. El total mostrado es el que devuelve la BD. Lógica en `src/lib/bookings/` y fechas encadenadas en `src/components/dates/date-range-fields.tsx` (reutilizable en T09 y T12). Sin `revalidatePath`: si en T09 se cachea «Mis reservas», hay que revalidarla tras reservar.
- 2026-12-02 — Deuda (T16): (1) error de prerender «unstable value `new Date()`» en `/`, que viene de T06: `todayMadrid()` en `src/components/catalog/catalog.tsx` se llama antes de leer cookies (posible arreglo: `connection()` antes). (2) `/registro` no admite `next`, así que el enlace «crea una cuenta» de la ficha no vuelve a ella. (3) El mensaje de `MAX_NIGHTS` muestra la fecha en ISO; usar `formatStayDate`. (4) Test de la conexión `onChange` → `reconcileCheckOut` en `DateRangeFields` (requiere entorno DOM). (5) Etiqueta del caso «R-05» en `supabase/tests/30_booking_flow.sql:266`, que también cae por R-06.
- 2026-12-02 — Para T17: `FilterForm` no tiene tests; añadir un test de HTML al tocarlo.
- 2026-12-02 — T09 y T10 seguidas sin intervención del usuario (decisión del usuario). Cada una tiene su bucle con Testing y su commit, sin push.
- 2026-12-02 — T10/P-01 (decisión del usuario): el anfitrión ve el nombre del inquilino de las reservas de sus casas, y nadie más lo ve. Requiere una migración que amplía `private.visible_profile_names()`/`profile_names` según `auth.uid()`. Develop la prueba en local (`test:db`) y el usuario la aplica en el SQL Editor antes de subir.
- 2026-12-02 — T09, T10 y T11 seguidas sin intervención del usuario (decisión del usuario), con un commit por tarea. El usuario sube al terminar T11, después de aplicar la migración de T10.
- 2026-12-02 — T11 (decisiones del usuario): (1) se publica sin fotos; el catálogo y la ficha muestran una imagen genérica si la casa no tiene fotos, y la subida sigue en T14. (2) Provincia como lista cerrada de las 50 provincias más Ceuta y Melilla, con los nombres del seed («Girona», «Navarra», «Valencia»…).
- 2026-12-02 — T09: `/mis-reservas` agrupa las reservas en Próximas, En curso y pasadas y Canceladas. La lógica está en `src/lib/bookings/my-bookings.ts` y `cancel.ts`: comprobación previa con `canCancel` y luego `rpc("cancel_booking")`. Tras cancelar se redirige a `?cancelada=<id>` para mostrar el aviso. La tarjeta (`BookingItem`) tiene un hueco `actions` para «Valorar» en T12.
- 2026-12-02 — Deuda (T16): el botón «Cancelar reserva» necesita JavaScript para el paso de confirmación; se podría resolver con `<details>` o `<dialog>`. El aviso `?cancelada=` sigue visible al recargar. La redirección tras cancelar como anfitrión no conserva `?casa=`.
- 2026-12-02 — T10: el panel `/anfitrion` muestra las reservas de las casas del anfitrión con el nombre del inquilino (`src/lib/bookings/host-bookings.ts`, `host-cancel.ts`, `src/components/host-panel/`). La migración `20261202150000_host_guest_names.sql` amplía `private.visible_profile_names()` con los inquilinos de las casas de `auth.uid()`; la vista `profile_names` no cambia. Encabezados de la página: `h1` y una sección `h2` por bloque, así que T11 y T13 añaden sus `h2`.
- 2026-12-02 — T11: se publica en `/anfitrion/casas/nueva`; «Tus casas» es una sección `h2` de `/anfitrion`. Topes de la app: título 100, descripción 2000, precio > 0 y ≤ 10 000 €/noche con 2 decimales (acepta coma), huéspedes 1–50, dormitorios 1–30. Provincias en `src/lib/houses/provinces.ts` (52): nombre oficial de uso habitual, en la lengua cooficial cuando difiere (A Coruña, Araba/Álava, Bizkaia, Gipuzkoa, Girona, Illes Balears, Lleida, Ourense) y en castellano en el resto. La imagen genérica es `src/components/house/no-photo.tsx` (SVG en línea), usada en el catálogo, la ficha y las tarjetas de reservas.
- 2026-12-02 — Deuda (T16): renombrar `CancelSuccess` a un aviso genérico (`SuccessNotice`), ya que también lo usa la publicación de casas. «Tus casas» no tiene paginación.
- 2026-12-02 — T12 y T13 seguidas sin intervención (decisión del usuario). Respuestas: valorar en página propia `/mis-reservas/<id>/valorar`; estadísticas con selector de mes (`?mes=AAAA-MM`, el actual por defecto) y gráfica de los últimos 12 meses; datos de demostración en un script SQL aparte (no migración) que el usuario pega en el SQL Editor.
- 2026-12-02 — T12 (Orquestador): la valoración es definitiva (no hay políticas de UPDATE ni DELETE en `reviews`) y el formulario lo avisa; sin plazo para valorar; estrellas como radios (sin JS); el INSERT solo envía `booking_id`, `rating` y `comment`.
- 2026-12-02 — T13 (Orquestador): agregación en TypeScript (función pura testeada) sobre las reservas y valoraciones que la RLS ya deja leer al anfitrión, sin migración. Página `/anfitrion/estadisticas`, enlazada desde el panel. Noches e ingresos del mes se reparten por noches (una reserva que cruza meses cuenta en cada mes lo suyo); ingresos = `total_price / noches × noches del mes`; las canceladas no cuentan. Tasa de cancelación = canceladas / todas las reservas con alguna noche en el mes, con desglose inquilino/anfitrión. La valoración media es de todo el histórico. Gráficas en SVG/CSS de servidor, sin dependencias nuevas.
- 2026-12-02 — T12: valorar en `/mis-reservas/[id]/valorar` (lógica en `src/lib/reviews/{schema,eligibility,errors,create,queries,actions}.ts`, vistas en `src/components/review/`). «Mis reservas» lee las valoraciones del usuario en paralelo (sin N+1) y muestra «Valorar estancia» o «Tu valoración: N★». Tras guardar, `revalidatePath` de `/mis-reservas` y `/casas/<id>` y aviso `?valorada=`. Script de demostración en `supabase/seed/demo-history.sql` (no es migración): 12 reservas del inquilino de prueba en las 3 primeras casas del anfitrión de prueba (6 pasadas confirmadas, 4 canceladas, 2 futuras), 4 valoraciones y 2 pasadas sin valorar; idempotente, en una transacción, desactiva solo `bookings_10_check_in_not_past` y lo reactiva antes del `commit`. `test:db` lo ejecuta dos veces (`80_demo_history.sql`).
- 2026-12-02 — **Pendiente del usuario (sin MCP en esta sesión no se pudo verificar):** (1) confirmar que la migración de T10 está aplicada: `select pg_get_functiondef('private.visible_profile_names()'::regprocedure)` contiene `h.host_id = ( SELECT auth.uid()`; (2) antes del script demo, `select tableowner from pg_tables where schemaname='public' and tablename='bookings'` debe ser `postgres` y debe existir el trigger `bookings_10_check_in_not_past`. Si no se cumple, el script falla y se deshace sin dejar nada.
- 2026-12-03 — T13: `/anfitrion/estadisticas` (enlace «Ver estadísticas» en `/anfitrion`). Agregación pura en `src/lib/stats/` (`months`, `allocation`, `aggregate`, `params`, `format`, `chart`) y carga en `queries.ts`. Céntimos: el tramo de noches [a, b) de una estancia de N noches y total T vale `floor(T·b/N) − floor(T·a/N)` (BigInt; la suma de los meses da exactamente T). Selector de mes con enlaces anterior/siguiente/actual y formulario GET con `<input type="month">`; `?mes=` inválido o repetido → mes actual con aviso. Gráficas en HTML/CSS (no SVG, por legibilidad en móvil) con tabla alternativa en `<details>`. `cancelled_by` nulo u otra persona → «Sin identificar». La ocupación cuenta todos los días del mes para cada casa, aunque se publicara a mitad de mes. Si la ventana de 12 meses supera las 1000 reservas (o 1000 valoraciones), la página muestra un error en lugar de datos incompletos (habría que paginar).
- 2026-12-03 — Deuda (T16): `month-selector.tsx` usa `pattern`/`placeholder` en `<input type="month">` (no válidos según HTML, solo útiles como respaldo de texto); los recuentos del desglose de cancelación y de valoraciones no usan `formatCount`.

## Bloqueos


