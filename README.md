# Alquería · Reserva de casas rurales

> Proyecto de prueba: desarrollo con un equipo de agentes de IA
>
> _**Alquería**: casa de campo tradicional con sus tierras, típica del Levante y Andalucía._

Aplicación web sencilla, al estilo de Airbnb, para que **anfitriones** publiquen casas rurales e **inquilinos** las busquen, reserven y valoren.

## Acceso rápido

- **App:** https://alqueria-woad.vercel.app
- **Usuarios de prueba:** `anfitrion@alqueria.test` (anfitrión) e `inquilino@alqueria.test` (inquilino).
  Las contraseñas no están en el repositorio: se facilitan aparte en la entrega
  (ver [Usuarios de prueba](#usuarios-de-prueba)).

## Qué hace

- **Anfitrión:** publica casas, las edita y sube sus fotos (hasta 10 por casa), ve las reservas de sus casas, puede cancelarlas y consulta estadísticas por mes (ingresos, ocupación, valoración media, tasa de cancelación y quién canceló) con gráficas de los últimos 12 meses.
- **Inquilino:** busca casas con filtros combinables (provincia, personas, rango de precio, mascotas, piscina, wifi y fechas disponibles), reserva, cancela y valora las estancias terminadas.
- **Visitante (sin cuenta):** ve el catálogo, las fichas de las casas y sus valoraciones.

Detalles que conviene conocer:

- **Filtro de precio (T17):** rango mínimo–máximo por noche (`min_price` y `max_price` en la URL) con un histograma de los
  precios reales de las casas que cumplen el resto de filtros y dos tiradores. Sin JavaScript funcionan los dos campos
  numéricos del formulario; los tiradores se montan en el cliente y se mantienen sincronizados con los campos.
- **Fechas encadenadas:** en el formulario de reserva y en el filtro de disponibilidad, la salida no puede ser anterior a la
  entrada más una noche (máximo 90 noches por reserva).
- **Fotos (T14):** el anfitrión elige una imagen, el navegador la reduce a WebP (≤ 1280 px) y la sube a Supabase Storage con su
  sesión; el bucket solo admite `image/webp` de hasta 2 MB y las políticas de Storage limitan la escritura a las carpetas
  de sus propias casas. Se pueden subir y borrar; no hay reordenación (la portada es la primera).
- **Eliminar casa (T18, H-03):** el anfitrión elimina una casa propia desde «Tus casas», con una página de confirmación que
  funciona sin JavaScript. Solo se puede si la casa **no tiene ninguna reserva** (tampoco canceladas: las reservas no se borran,
  conservan el historial); la base de datos lo impide con `bookings.house_id ON DELETE RESTRICT` y la app lo explica antes de
  intentarlo. Al eliminarla se borran también sus fotos (primero los objetos de Storage, con la sesión del usuario, y después la casa).

El detalle funcional (modelo de datos, reglas de negocio y tareas) está en [docs/SPEC.md](docs/SPEC.md).

## Cómo se ha construido: equipo de agentes

He organizado el desarrollo con tres agentes de Claude Code con responsabilidades separadas. La idea es la de un equipo real: quien programa no se revisa a sí mismo y quien revisa no puede "arreglar" lo que revisa.

```
Orquestador (CLAUDE.md)
   │ delega tarea (TAREA · CONTEXTO · REQUISITOS · CRITERIOS · NO HAGAS)
   ▼
Develop ──► Testing ──► PASS → informe en docs/reviews/ + PROGRESS + commit
   ▲           │
   └── FAIL ───┘ (lista de fallos con código y archivo:línea, máx. 5 iteraciones)
```

| Agente | Archivo | Rol |
|---|---|---|
| Orquestador | [CLAUDE.md](CLAUDE.md) | Elige la siguiente tarea, la delega con un encargo completo, controla el bucle de calidad, registra cada veredicto y hace los commits. No escribe código de la app. |
| Develop | [develop.md](.claude/agents/develop.md) | Programa la tarea cumpliendo las directrices y las reglas de negocio. No hace commits ni toca la documentación. |
| Testing | [testing.md](.claude/agents/testing.md) | Revisa a Develop contra [DIRECTRICES](docs/DIRECTRICES.md) y [SPEC](docs/SPEC.md): ejecuta los checks y devuelve `PASS` o `FAIL` con cada fallo localizado. Solo lectura. |

Por qué lo he diseñado así:

- **Testing no puede editar código.** Si el revisor corrige, acaba aprobando sus propios cambios y el fallo no deja rastro. Al ser de solo lectura, cada fallo tiene que volver a Develop y queda registrado.
- **Las reglas son verificables.** Cada directriz (`D-XX`) y cada regla de negocio (`R-`, `C-`, `V-`, `H-`) tiene un código, así que Testing reporta fallos concretos y Develop sabe exactamente qué corregir.
- **Los agentes no pueden bajar el listón.** `DIRECTRICES.md` y `SPEC.md` solo los cambio yo (o el Orquestador con mi aprobación); Develop no puede modificar las reglas contra las que se le evalúa.
- **Encargos autocontenidos.** Los subagentes no ven la conversación, así que el Orquestador les pasa todo el contexto con una estructura fija, incluido lo que queda fuera de la tarea.
- **Límite de 5 iteraciones.** Si una tarea no converge, se marca como bloqueada y me la devuelve, en lugar de entrar en un bucle infinito.
- **El historial cuenta el proceso.** Un commit por iteración (`fix(review-N): ...`) e informes literales FAIL → PASS en `docs/reviews/`.

**Pruebas del proceso:** [SPEC](docs/SPEC.md) · [PROGRESS](docs/PROGRESS.md) · [DIRECTRICES](docs/DIRECTRICES.md) · [Revisiones](docs/reviews/)

_Cifras (de los informes de [docs/reviews/](docs/reviews/)): 18 tareas (T01–T18) · 26 iteraciones de revisión · **7 veces `FAIL`**
(T01, T03, T04, T05, T14, T16 y T18). Diez tareas pasaron a la primera, siete necesitaron una segunda iteración tras un `FAIL`, y la T02 tiene dos iteraciones `PASS`
(código y despliegue) porque el primer despliegue falló por una variable de entorno mal nombrada y de tipo incorrecto en Vercel, sin cambios de código._

Qué cazó Testing (cada enlace lleva al informe literal):

- **Tests que pasaban por la razón equivocada.** En [T03](docs/reviews/T03-esquema-rls.md), Testing mutó las políticas RLS (probó 34
  mutaciones): el 42501 que esperaba el test de R-05 lo provocaba en realidad R-06, y el del test de `status` lo provocaba
  `cancelled_at`, así que quitar la cláusula correspondiente dejaba los 120 tests en verde.
- **Redirección abierta.** En [T05](docs/reviews/T05-auth-roles.md), `safeRedirectPath` comprobaba la ruta antes de normalizarla:
  `/.//evil.com` acababa devolviendo `//evil.com`.
- **Un test debilitado por un cambio posterior.** También en T05, tras restringir la lectura de perfiles (P-01) el test de la
  política de UPDATE ya no detectaba una política rota; y un `GRANT USAGE` sobre el esquema `private` era innecesario
  y su comentario decía lo contrario.
- **Una regla de commits demasiado laxa.** En [T01](docs/reviews/T01-setup.md), `feat: Añadir Página Inicial` pasaba el
  hook de commitlint porque la detección de mayúsculas no cubría las letras acentuadas.
- **Políticas de Storage sin cobertura.** En [T14](docs/reviews/T14-subida-fotos.md) sobrevivían seis mutaciones (por ejemplo,
  una expresión regular sin el ancla `^` aceptaba subcarpetas con un UUID, y el test de «otro bucket» no comprobaba nada
  porque ese bucket estaba vacío).
- **Objetos huérfanos en Storage.** También en T14: si fallaba la lectura del perfil, la subida quedaba sin registrar ni borrar,
  y la limpieza ante un fallo podía borrar el archivo de una foto ya registrada.
- **Documentación rota.** En [T04](docs/reviews/T04-seed.md), una línea en blanco partía la tabla de variables de entorno
  del README (único fallo de esa iteración).


## Decisiones

| Decisión | Alternativa descartada | Motivo |
|---|---|---|
| Supabase | Firebase | Postgres relacional: permite restricciones como `EXCLUDE` para los solapes, RLS por fila y consultas SQL para las estadísticas. Además da Auth y Storage en el plan gratuito. |
| Reglas críticas en la base de datos (`EXCLUDE`, `CHECK`, triggers, RLS) | Validar solo en el código | El código valida para dar buenos mensajes de error, pero la BD es la última garantía: dos reservas simultáneas no pueden solaparse aunque falle la app. |
| Cancelar = cambiar el estado | Borrar la reserva | Conserva el historial, quién canceló y cuándo, y permite calcular la tasa de cancelación. Las fechas quedan libres porque la restricción de solape solo aplica a reservas confirmadas. |
| Seguimiento en archivos del repo (SPEC / PROGRESS / reviews) | Issues de GitHub | Los agentes los leen y actualizan directamente, y quedan versionados junto al código como prueba del proceso. |
| Conventional Commits con Husky y commitlint | Mensajes libres | Historial legible y uniforme también para los commits que hacen los agentes; el hook rechaza los mensajes incorrectos. |
| Alcance acotado con orden de recorte definido de antemano | Decidir sobre la marcha | Si falta tiempo ya sé qué sacrificar (filtro de precio T17 → subida de fotos T14 → edición T15 → gráficas de T13) y qué no se toca nunca (despliegue público y bucle de revisión). Al final no hizo falta recortar nada. |
| Vercel | Servidor propio | Despliegue nativo de Next.js, gratuito, con URL pública y sin mantener infraestructura. |

## Stack

Next.js (App Router) · TypeScript estricto · Tailwind CSS · Supabase (Postgres, Auth, Storage) · Vercel · Vitest · ESLint · Husky + commitlint

## Estructura

```
src/app/              rutas y páginas (App Router)
src/components/       componentes de UI reutilizables, por área (auth, booking, catalog, dates, host-panel,
                      host-stats, house, my-bookings, review, ui)
src/lib/              lógica pura, validaciones (zod) y clientes de Supabase
src/lib/auth/         sesión, rol (de public.profiles), acceso por rol y Server Actions de auth
src/lib/catalog/      filtros del catálogo, consultas y histograma de precios
src/lib/houses/       publicar, editar y fotos de casas; ficha de casa
src/lib/bookings/     reservar, cancelar (inquilino y anfitrión), «Mis reservas» y reservas del panel
src/lib/reviews/      valorar estancias, elegibilidad y estadísticas de valoraciones
src/lib/stats/        agregación pura de las estadísticas del anfitrión
src/lib/supabase/     clientes de Supabase (navegador, servidor y proxy)
src/proxy.ts          refresco de la sesión de Supabase en cada petición
supabase/migrations/  esquema, restricciones, triggers y RLS (SQL)
supabase/tests/       tests SQL de las reglas de negocio (Postgres en Docker)
supabase/seed/        seed de datos de prueba, su verificación, las fotos (.webp) y demo-history.sql
docs/                 SPEC, PROGRESS, DIRECTRICES y revisiones
```

## Ejecutar en local

Requisitos: Node 22.18+ (campo `engines` de `package.json`) y npm. Docker solo para los tests de base de datos.

```bash
npm install                # instala dependencias y el hook de commitlint
cp .env.example .env.local # y rellena las variables (ver abajo)
npm run dev                # http://localhost:3000
```

Variables de `.env.local` (en *Project Settings → API* de Supabase):

| Variable | Valor | Dónde |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<ref>.supabase.co` | Local y Vercel (tipo *Config*, no *Secret*) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Clave pública `sb_publishable_…` | Local y Vercel (tipo *Config*, no *Secret*) |
| `SUPABASE_SECRET_KEY` | Clave secreta `sb_secret_…` | Solo local, para el seed. **No** va en Vercel |
| `SEED_HOST_PASSWORD` | Contraseña del anfitrión de prueba (mín. 6 caracteres) | Solo local, para el seed |
| `SEED_GUEST_PASSWORD` | Contraseña del inquilino de prueba (mín. 6 caracteres) | Solo local, para el seed |

Las variables `NEXT_PUBLIC_*` se incrustan al compilar: si se cambian en Vercel hay que volver a desplegar.
Las claves secretas de Supabase nunca llevan el prefijo `NEXT_PUBLIC_` y la app no las usa:
`SUPABASE_SECRET_KEY` solo la leen los scripts del seed.

Checks de calidad:

```bash
npm run lint && npm run typecheck && npm test && npm run build
npm run test:db            # aplica las migraciones en un Postgres temporal (Docker) y prueba las reglas
```

### Datos de prueba (seed)

Los scripts son TypeScript y se ejecutan con el *type stripping* de Node (de ahí el requisito de Node 22.18+),
sin compilar. Necesitan las migraciones ya aplicadas y leen `.env.local`.

```bash
npm run seed         # crea o actualiza 1 anfitrión, 1 inquilino, las casas y sus fotos
npm run seed:check   # verifica el resultado con la clave pública, como el catálogo
```

- El seed es **idempotente**: se puede repetir sin duplicar usuarios, casas, fotos ni objetos de Storage.
  Los usuarios se reutilizan por email y su contraseña se actualiza con la de `.env.local`.
- Si falta alguna variable, falla antes de tocar nada y dice cuál.
- La clave secreta solo se usa para crear los usuarios (Auth) y subir las fotos (Storage); las
  tablas las escribe con la sesión del anfitrión de prueba, a través de RLS, como lo haría la app.
- Usuarios de prueba: `anfitrion@alqueria.test` (host) e `inquilino@alqueria.test` (guest), con las contraseñas de
  `SEED_HOST_PASSWORD` y `SEED_GUEST_PASSWORD`. Si el email ya existe con otro rol, el seed se detiene sin modificar nada.
- `seed:check` falla si falta algo del seed y solo **avisa** (no falla) si hay casas que no son del seed, por ejemplo
  las publicadas desde la app.
- Datos en `supabase/seed/data.mts`; fotos optimizadas (`.webp`, ≤ 1280 px por lado, < 200 KB) en
  `supabase/seed/photos/`, con sus créditos y licencias en `supabase/seed/photos/CREDITS.md`.
- Historial de demostración (opcional): `supabase/seed/demo-history.sql` **no** es una migración. Se pega entero en el
  SQL Editor de Supabase tras el seed y crea, para los usuarios de prueba, 12 reservas (pasadas, canceladas y futuras)
  y 4 valoraciones, de modo que las estadísticas y las valoraciones tengan datos. Es idempotente y las fechas son relativas
  a «hoy» en Madrid. `npm run test:db` lo ejecuta dos veces para comprobarlo.
- Para cambiar las fotos: descarga los originales a una carpeta local con nombres `<slug>-<n>.jpg`
  y ejecuta `npm run seed:photos -- <carpeta>` (las optimiza con `sharp`; no forma parte del seed).

### Base de datos

Las migraciones de `supabase/migrations/` se aplican a mano en el **SQL Editor** de Supabase,
en orden por nombre de archivo, pegando cada archivo entero y ejecutándolo. Cada archivo va en una
transacción: si falla, no deja cambios a medias. Antes, `npm run test:db` las prueba en local.

| Migración | Contenido |
|---|---|
| `20261202120000_schema.sql` | Tablas, claves, `CHECK`, `EXCLUDE` (R-01) e índices |
| `20261202120100_functions_triggers.sql` | `today_madrid()`, alta de perfiles, R-02/R-03/R-04, `cancel_booking()` |
| `20261202120200_rls_policies.sql` | RLS, políticas y privilegios |
| `20261202120300_storage_bucket.sql` | Bucket público `house-photos` |
| `20261202130000_profiles_privacy.sql` | P-01: perfiles privados y vista `profile_names` |
| `20261202140000_catalog_availability.sql` | `unavailable_house_ids()`: disponibilidad para el catálogo sin exponer `bookings` |
| `20261202150000_host_guest_names.sql` | P-01 ampliada: el anfitrión ve el nombre de los inquilinos de sus casas |
| `20261203100000_storage_photo_policies.sql` | Bucket `house-photos` limitado a WebP de 2 MB y políticas de Storage para las fotos del anfitrión |

**P-01 (privacidad de perfiles, provisional).** Tras `20261202130000_profiles_privacy.sql`:

- Un visitante no puede leer `public.profiles` (la consulta falla con *permission denied*).
- Cada usuario autenticado lee solo **su** perfil completo (nombre y rol).
- El nombre visible de otros usuarios se lee de la vista `public.profile_names` (`id`, `full_name`;
  sin rol), que solo incluye a anfitriones con alguna casa y a autores de alguna valoración y, solo para un
  anfitrión, a los inquilinos con reservas en sus casas (`20261202150000_host_guest_names.sql`). Por
  ejemplo: `supabase.from("profile_names").select("id, full_name").in("id", hostIds)`.
- La vista es `security_invoker` y se apoya en la función `private.visible_profile_names()`
  (`SECURITY DEFINER`) del esquema `private`, que la API de Supabase no expone. **No** añadas
  `private` a los *Exposed schemas* de la API.

## Cuentas, roles y rutas

| Ruta | Quién | Qué |
|---|---|---|
| `/` | Todos | Catálogo con filtros (provincia, personas, rango de precio, mascotas, piscina, wifi y fechas) |
| `/casas/[id]` | Todos | Ficha de la casa: galería, datos, valoraciones y media. Un inquilino puede reservar desde aquí |
| `/registro` | Visitante | Crear cuenta con nombre, email, contraseña (8–72 caracteres) y rol (Anfitrión o Inquilino). Entra al momento. Acepta `?next=/ruta` (solo rutas internas) para volver a la página de origen |
| `/login` | Visitante | Entrar con email y contraseña. Acepta `?next=/ruta` (solo rutas internas) para volver a la página pedida |
| `/mis-reservas` | Solo `guest` | Reservas del inquilino (próximas, en curso y pasadas, canceladas); cancelar y valorar |
| `/mis-reservas/[id]/valorar` | Solo `guest` | Valorar una estancia terminada (1–5 estrellas y comentario opcional; la valoración es definitiva) |
| `/anfitrion` | Solo `host` | Panel del anfitrión: «Tus casas» y reservas de sus casas (con filtro por casa y cancelación) |
| `/anfitrion/casas/nueva` | Solo `host` | Publicar una casa |
| `/anfitrion/casas/[id]/editar` | Solo `host` | Editar una casa propia (las reservas existentes no cambian) |
| `/anfitrion/casas/[id]/fotos` | Solo `host` | Subir y borrar las fotos de una casa propia |
| `/anfitrion/casas/[id]/eliminar` | Solo `host` | Confirmar y eliminar una casa propia sin reservas |
| `/anfitrion/estadisticas` | Solo `host` | Estadísticas por mes (`?mes=AAAA-MM`) y gráficas de los últimos 12 meses |

- El rol se elige al registrarse y no se puede cambiar. La app lo lee **siempre** de `public.profiles`
  (nunca de `user_metadata` ni del JWT, que el usuario puede modificar).
- Sin sesión, las zonas privadas redirigen a `/login?next=…`; con el rol equivocado se muestra un aviso
  de acceso no permitido y el contenido nunca se renderiza. La comprobación se hace en el servidor en
  cada layout y página privados (`RoleGate`); el proxy solo adelanta la redirección de los visitantes.
- Para añadir una página privada, envuélvela en `PanelShell` (o `RoleGate`) con su rol.
- La confirmación de email está desactivada en Supabase (*Authentication → Email → Confirm email*); si
  se activara, el registro avisa de que hay que confirmar el email antes de entrar.

## Usuarios de prueba

| Email | Rol |
|---|---|
| `anfitrion@alqueria.test` | Anfitrión (`host`) |
| `inquilino@alqueria.test` | Inquilino (`guest`) |

Las contraseñas **no** se guardan en el repositorio. Las fija `npm run seed` a partir de `SEED_HOST_PASSWORD` y
`SEED_GUEST_PASSWORD` de `.env.local` y se facilitan aparte en la entrega. También se puede crear una cuenta nueva en
`/registro` y elegir el rol.

Recorrido sugerido, unos 5 minutos:

1. **Como anfitrión:** entra y publica una casa en `/anfitrion/casas/nueva`; edítala y sube una foto desde «Fotos»
   (el navegador la reduce a WebP antes de subirla). En «Reservas de tus casas» filtra por casa y, si hay una reserva próxima,
   cancélala. En «Ver estadísticas» cambia de mes: con `supabase/seed/demo-history.sql` aplicado hay datos de varios meses,
   canceladas incluidas.
2. **Como inquilino:** en el catálogo prueba el rango de precio (campos y tiradores del histograma) junto a provincia, personas
   y fechas. Abre una ficha, reserva con fechas libres y comprueba el total; cancela la reserva desde «Mis reservas».
   Valora una estancia ya terminada (con el historial de demostración hay dos pasadas sin valorar).
3. **Sin sesión:** el catálogo y las fichas se ven sin cuenta. `/anfitrion` y `/mis-reservas` redirigen a `/login`, y un
   inquilino que abre `/anfitrion` (o al revés) recibe un aviso de acceso no permitido.

## Estado y alcance

**Hecho y en producción** ([https://alqueria-woad.vercel.app](https://alqueria-woad.vercel.app)): las tareas T01–T17 pasaron la
revisión de Testing (`PASS`); T16 es la entrega (README, usuarios de prueba y la deuda menor anotada durante el
desarrollo). Las migraciones están aplicadas en el Supabase de producción. Después de la entrega se añadió T18 (eliminar casa
desde la web), sin migración nueva, porque había una casa de prueba en producción que solo se podía quitar con SQL.

**Recortado:** nada. Las tareas opcionales (T14 subida de fotos, T15 editar casa y T17 filtro de precio) se hicieron, así que no
se llegó a usar el orden de recorte. T17 no estaba en el plan inicial: se añadió después de un comentario externo, igual que
las fechas encadenadas del formulario de reserva.

El estado de cada tarea, las decisiones y su motivo están en [docs/PROGRESS.md](docs/PROGRESS.md); los veredictos de Testing,
en [docs/reviews/](docs/reviews/). Al entregar, `npm test` ejecutaba 1102 tests y `npm run test:db` 410 comprobaciones SQL; con
la tarea posterior T18 (eliminar casa), `npm test` ejecuta 1149 tests y `npm run test:db` 426 comprobaciones SQL.

## Con más tiempo

Cosas que **no** están hechas y que haría, de lo anotado durante el desarrollo:

- **404 HTTP real para casas inexistentes.** Con `cacheComponents`, `/casas/<id inexistente>` muestra «Casa no encontrada»
  con `noindex` pero con estado HTTP 200. Un 404 real exigiría validar el id en `src/proxy.ts`.
- **Bloquear en el calendario los días ya reservados.** Hoy el selector de fechas evita rangos imposibles (salida anterior a la
  entrada, más de 90 noches), pero no marca los días ocupados: el solape lo rechaza la base de datos al reservar (R-01).
  Haría falta un calendario propio y una función que exponga solo los rangos ocupados, como `unavailable_house_ids()`.
- **Paginación y volumen.** «Tus casas» no está paginada, y si la ventana de 12 meses de las estadísticas supera las 1000
  reservas (o 1000 valoraciones) la página muestra un error en lugar de datos incompletos. Habría que paginar o agregar en SQL.
- **Fotos.** No se pueden reordenar, elegir portada ni editar; el límite de 10 por casa está solo en la app, no en la base de datos.
  Las fotos del seed son provisionales: sin autor ni URL de origen (solo la licencia de Pexels en
  [CREDITS.md](supabase/seed/photos/CREDITS.md)) y sin imágenes de piscina ni de casa cueva.
- **P-01 es provisional.** La privacidad de perfiles (solo el dueño lee su perfil; los nombres visibles salen de una vista)
  se decidió como medida provisional y habría que revisarla; además, cada consulta a `profile_names` recorre todos los
  perfiles, lo que va bien con este volumen pero habría que revisar si crece.
- **Cancelar sin JavaScript.** El paso de confirmación del botón «Cancelar reserva» necesita JavaScript (se podría resolver con
  `<details>` o `<dialog>`), y el aviso `?cancelada=` sigue visible al recargar la página.
- **Pruebas en navegador.** Los componentes de cliente se prueban con funciones puras y HTML renderizado en el servidor; no hay
  tests de componentes con DOM ni de extremo a extremo. Los tiradores del histograma de precio no los he comprobado arrastrándolos
  en un navegador real.
- **Entorno de pruebas fiel a producción.** Los *stubs* de `test:db` dan a `service_role` privilegios sobre `public` que en
  producción no tiene, así que `test:db` no representa bien a ese rol (la app y los scripts no dependen de él).
- **Sin integración continua.** Los checks (`lint`, `typecheck`, `test`, `build`, `test:db`) se ejecutan a mano, y las migraciones
  se aplican a mano en el SQL Editor, sin Supabase CLI.
- **Eliminar casas con reservas.** Solo se pueden eliminar casas sin ninguna reserva (H-03); una casa con historial no se puede
  quitar del catálogo (haría falta un estado «archivada» u oculta). Además, si una reserva entra justo entre la comprobación y el
  borrado, la casa conserva su fila pero ya habrá perdido sus fotos (la app lo avisa y quita sus filas de `house_photos`).
- **Funcionalidad que no se planteó:** editar o borrar valoraciones (son definitivas por decisión) y recuperar la contraseña.

## Aprendizajes

- **Las reglas críticas, en la base de datos.** Los solapes (`EXCLUDE`), la capacidad, las fechas y los permisos (RLS) los
  garantiza Postgres; el código solo da mejores mensajes. Probarlas contra un Postgres local con `test:db` me dio
  confianza para ir añadiendo funcionalidad encima sin romperlas.
- **Un test en verde no demuestra que la regla funcione.** Varios `FAIL` (T03, T05 y T14) eran tests que pasaban por la razón
  equivocada, y solo se vio al quitar una cláusula de la migración y comprobar si algún test fallaba.
- **Que Testing no pueda editar tiene un coste y un beneficio.** Cada fallo tiene que volver a Develop y queda escrito: 7 `FAIL`
  en 18 tareas, todos con su rastro. El coste son más iteraciones, y los encargos tienen que ser completos porque los
  subagentes no ven la conversación.
- **`cacheComponents` obliga a pensar qué es estático.** Todo acceso a cookies o a `searchParams` va dentro de `<Suspense>`, y
  calcular «hoy» antes de un acceso dinámico da un aviso de prerender (lo resolví con `connection()`). La contrapartida es
  que la ficha de una casa inexistente responde 200 en lugar de 404.
- **Local no es producción.** En producción `service_role` no tiene privilegios sobre las tablas de `public`, y en los *stubs*
  locales sí. El seed escribe las tablas con la sesión del anfitrión, a través de RLS, y para comprobar el estado real
  usé el MCP de Supabase en solo lectura.
- **La privacidad de los perfiles se amplió por casos de uso.** Primero se restringió la lectura de `profiles` (P-01); después, el
  panel del anfitrión necesitó ver el nombre de los inquilinos de sus casas, y se resolvió ampliando la función
  `SECURITY DEFINER` del esquema `private` en lugar de abrir la tabla.

## Licencia

Código bajo licencia [MIT](LICENSE) © 2026 Raúl Pérez Álvarez.

Las fotos de `supabase/seed/photos/` no están cubiertas por la licencia MIT: proceden de Pexels y se usan bajo la
[licencia de Pexels](https://www.pexels.com/license/) (ver [CREDITS.md](supabase/seed/photos/CREDITS.md)).
