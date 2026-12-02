# Alquería · Reserva de casas rurales

> Proyecto de prueba: desarrollo con un equipo de agentes de IA
>
> _**Alquería**: casa de campo tradicional con sus tierras, típica del Levante y Andalucía._

Aplicación web sencilla, al estilo de Airbnb, para que **anfitriones** publiquen casas rurales e **inquilinos** las busquen, reserven y valoren.

## Acceso rápido

- **App:** https://alqueria-woad.vercel.app
- **Usuarios de prueba:** _facilitados en la entrega_ (un anfitrión y un inquilino)

## Qué hace

- **Anfitrión:** publica casas, ve las reservas de sus casas, puede cancelarlas y consulta estadísticas (ingresos, ocupación, valoración media, tasa de cancelación).
- **Inquilino:** busca casas con filtros combinables (provincia, personas, precio, mascotas, piscina, wifi y fechas disponibles), reserva, cancela y valora las estancias terminadas.
- **Visitante (sin cuenta):** ve el catálogo, las fichas de las casas y sus valoraciones.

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

_Cifras: 16 tareas · Pendiente: iteraciones de revisión y fallos detectados por Testing._

## Decisiones

| Decisión | Alternativa descartada | Motivo |
|---|---|---|
| Supabase | Firebase | Postgres relacional: permite restricciones como `EXCLUDE` para los solapes, RLS por fila y consultas SQL para las estadísticas. Además da Auth y Storage en el plan gratuito. |
| Reglas críticas en la base de datos (`EXCLUDE`, `CHECK`, triggers, RLS) | Validar solo en el código | El código valida para dar buenos mensajes de error, pero la BD es la última garantía: dos reservas simultáneas no pueden solaparse aunque falle la app. |
| Cancelar = cambiar el estado | Borrar la reserva | Conserva el historial, quién canceló y cuándo, y permite calcular la tasa de cancelación. Las fechas quedan libres porque la restricción de solape solo aplica a reservas confirmadas. |
| Seguimiento en archivos del repo (SPEC / PROGRESS / reviews) | Issues de GitHub | Los agentes los leen y actualizan directamente, y quedan versionados junto al código como prueba del proceso. |
| Conventional Commits con Husky y commitlint | Mensajes libres | Historial legible y uniforme también para los commits que hacen los agentes; el hook rechaza los mensajes incorrectos. |
| Alcance acotado con orden de recorte definido de antemano | Decidir sobre la marcha | Si falta tiempo ya sé qué sacrificar (fotos subidas → edición → gráficas) y qué no se toca nunca (despliegue público y bucle de revisión). |
| Vercel | Servidor propio | Despliegue nativo de Next.js, gratuito, con URL pública y sin mantener infraestructura. |

## Stack

Next.js (App Router) · TypeScript estricto · Tailwind CSS · Supabase (Postgres, Auth, Storage) · Vercel · Vitest · ESLint · Husky + commitlint

## Estructura

```
src/app/              rutas y páginas (App Router)
src/components/       componentes de UI reutilizables
src/lib/              lógica pura, validaciones (zod) y clientes de Supabase
src/lib/auth/         sesión, rol (de public.profiles), acceso por rol y Server Actions de auth
src/proxy.ts          refresco de la sesión de Supabase en cada petición
supabase/migrations/  esquema, restricciones, triggers y RLS (SQL)
supabase/tests/       tests SQL de las reglas de negocio (Postgres en Docker)
supabase/seed/        seed de datos de prueba, su verificación y las fotos (.webp)
docs/                 SPEC, PROGRESS, DIRECTRICES y revisiones
```

## Ejecutar en local

Requisitos: Node 20+ y npm. Docker solo para los tests de base de datos.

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

Requiere Node 22.18+ (los scripts son TypeScript y se ejecutan con el *type stripping* de Node,
sin compilar) y las migraciones ya aplicadas. Lee `.env.local`.

```bash
npm run seed         # crea o actualiza 1 anfitrión, 1 inquilino, las casas y sus fotos
npm run seed:check   # verifica el resultado con la clave pública, como el catálogo
```

- El seed es **idempotente**: se puede repetir sin duplicar usuarios, casas, fotos ni objetos de Storage.
  Los usuarios se reutilizan por email y su contraseña se actualiza con la de `.env.local`.
- Si falta alguna variable, falla antes de tocar nada y dice cuál.
- La clave secreta solo se usa para crear los usuarios (Auth) y subir las fotos (Storage); las
  tablas las escribe con la sesión del anfitrión de prueba, a través de RLS, como lo haría la app.
- Usuarios de prueba: `anfitrion@alqueria.test` (host) e `inquilino@alqueria.test` (guest).
- Datos en `supabase/seed/data.mts`; fotos optimizadas (`.webp`, ≤ 1280 px por lado, < 200 KB) en
  `supabase/seed/photos/`, con sus créditos y licencias en `supabase/seed/photos/CREDITS.md`.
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

**P-01 (privacidad de perfiles, provisional).** Tras `20261202130000_profiles_privacy.sql`:

- Un visitante no puede leer `public.profiles` (la consulta falla con *permission denied*).
- Cada usuario autenticado lee solo **su** perfil completo (nombre y rol).
- El nombre visible de otros usuarios se lee de la vista `public.profile_names` (`id`, `full_name`;
  sin rol), que solo incluye a anfitriones con alguna casa y a autores de alguna valoración. Por
  ejemplo: `supabase.from("profile_names").select("id, full_name").in("id", hostIds)`.
- La vista es `security_invoker` y se apoya en la función `private.visible_profile_names()`
  (`SECURITY DEFINER`) del esquema `private`, que la API de Supabase no expone. **No** añadas
  `private` a los *Exposed schemas* de la API.

## Cuentas, roles y rutas

| Ruta | Quién | Qué |
|---|---|---|
| `/registro` | Visitante | Crear cuenta con nombre, email, contraseña (8–72 caracteres) y rol (Anfitrión o Inquilino). Entra al momento |
| `/login` | Visitante | Entrar con email y contraseña. Acepta `?next=/ruta` (solo rutas internas) para volver a la página pedida |
| `/anfitrion` | Solo `host` | Panel del anfitrión (contenido en T10–T13) |
| `/mis-reservas` | Solo `guest` | Reservas del inquilino (contenido en T09) |

- El rol se elige al registrarse y no se puede cambiar. La app lo lee **siempre** de `public.profiles`
  (nunca de `user_metadata` ni del JWT, que el usuario puede modificar).
- Sin sesión, las zonas privadas redirigen a `/login?next=…`; con el rol equivocado se muestra un aviso
  de acceso no permitido y el contenido nunca se renderiza. La comprobación se hace en el servidor en
  cada layout y página privados (`RoleGate`); el proxy solo adelanta la redirección de los visitantes.
- Para añadir una página privada, envuélvela en `PanelShell` (o `RoleGate`) con su rol.
- La confirmación de email está desactivada en Supabase (*Authentication → Email → Confirm email*); si
  se activara, el registro avisa de que hay que confirmar el email antes de entrar.

## Estado y alcance

_Pendiente_ · Estado actualizado de cada tarea en [docs/PROGRESS.md](docs/PROGRESS.md).

## Con más tiempo

_Pendiente_

## Aprendizajes

_Pendiente_

## Licencia

Código bajo licencia [MIT](LICENSE) © 2026 Raúl Pérez Álvarez.

Las fotos de `supabase/seed/photos/` no están cubiertas por la licencia MIT: proceden de Pexels y se usan bajo la
[licencia de Pexels](https://www.pexels.com/license/) (ver [CREDITS.md](supabase/seed/photos/CREDITS.md)).
