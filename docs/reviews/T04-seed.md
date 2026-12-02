# T04 — Seed: casas, fotos, usuarios de prueba

Antes de la revisión, Develop se detuvo dos veces por las fotos: la descarga automática desde Unsplash/Pexels
fue denegada (sin clave de API) y el usuario descargó 29 fotos de Pexels a mano. De ellas se usan 19, de forma
provisional (sin foto de piscina ni de casa cueva). El seed se ejecutó dos veces contra producción antes de la
revisión.

## Iteración 1 — FAIL

```
VEREDICTO: FAIL
Tarea: T04 — Seed: casas, fotos, usuarios de prueba
Checks: lint ✔ typecheck ✔ test ✔ (91/91) build ✔ test:db ✔ (133 comprobaciones) seed:check ✔
Reglas verificadas: H-02 ✔ D-01 ✔ D-02 ✔ D-03 ✔ (zod para el entorno y los datos) D-04 ✔ D-05 ✔ (sin migraciones nuevas) D-06 n/a D-07 ✔ D-08 ✔

Hay un solo fallo y su corrección es trivial.

1. [DOC / criterio "documentación del seed"] README.md:99 — En la tabla de variables de `.env.local` hay una línea en blanco entre la fila de `NEXT_PUBLIC_SUPABASE_ANON_KEY` (línea 98) y la de `SUPABASE_SECRET_KEY` (línea 100). Esa línea corta la tabla. Las filas 100–102 (`SUPABASE_SECRET_KEY`, `SEED_HOST_PASSWORD`, `SEED_GUEST_PASSWORD`) no tienen cabecera ni fila separadora, así que en GitHub no se ven como tabla: salen como un párrafo de texto con barras. Precisamente son las tres variables nuevas de T04.
   Corrección: borrar la línea en blanco 99 para que las tres filas sigan dentro de la tabla de las líneas 94–98.

Lo que he comprobado y está bien
- Producción, solo lectura con la clave anon (mi propio script, además de `seed:check`):
  - Se leen 9 casas, todas del mismo anfitrión.
  - Hay 19 filas en `house_photos` (3+2×8) y ninguna posición repetida.
  - Las 19 URLs públicas devuelven 200 y `image/webp`, con cabecera RIFF/WEBP y entre 42 994 y 195 856 bytes (todas por debajo de 200 KB).
  - En `profiles` hay un host y un guest, y `reviews` está vacía.
  - `bookings` sigue dando "permission denied" a anon.
- `seed:check`: los dos usuarios inician sesión con el rol y el nombre correctos, y salen 9 casas y 19 fotos sin duplicados.
- D-07: sin ninguna variable de entorno (`env -i`), `seed.mts` y `check.mts` paran antes de conectarse. Nombran cada variable que falta, no muestran ningún valor y terminan con código 1.
- Fotos locales:
  - Las 19 son WebP de 1280 px como máximo por lado.
  - No llevan EXIF, ICC ni XMP.
  - Todas tienen su fila en CREDITS.md, y no hay fotos sobrantes en la carpeta.
- Secretos y versionado:
  - No hay claves ni contraseñas en los archivos versionados ni en `supabase/seed/`.
  - `.env.local` está ignorado por `.env*`, y `.env.example` trae las tres variables vacías.
  - `src/` no menciona `SUPABASE_SECRET_KEY` ni `service_role`.
  - No hay `any`, `@ts-ignore` ni `console.log`.
- Idempotencia por diseño:
  - Casas: upsert por UUID fijo.
  - Filas de fotos: upsert por `(house_id, position)`, que tiene restricción UNIQUE en la migración, y se borran las filas con `position >= n`.
  - Storage: subida con `upsert: true` a la ruta fija `<house_id>/<n>.webp`, y se borran los objetos sobrantes.
  - Usuarios: se reutilizan buscándolos por email.
- Tests (D-08): cubren la validación del entorno, H-02 y los límites del esquema (incluido numeric(10,2)), 8–10 casas, 2–4 fotos, duplicados, rutas y filas, objetos sobrantes, el nombre de las fotos optimizadas, el tamaño, formato y dimensiones de las fotos, los créditos y la lógica de `verify.mts`.

Lo que pediste evaluar: escribir las tablas con la sesión del anfitrión
- Está bien hecho y es seguro. La clave secreta solo se usa para Auth admin y para Storage. Las tablas se escriben como `authenticated` a través de RLS, igual que lo hará la app, así que el seed pasa por H-01 en lugar de saltárselo. Es el camino con menos privilegios, y no hacía falta ninguna migración.
- Las migraciones ya permiten todo lo que necesita: `authenticated` puede hacer insert, update y delete en `houses` y `house_photos`, existen las políticas de UPDATE necesarias para el upsert, y `authenticated` puede actualizar `full_name` en `profiles`.

Observaciones no bloqueantes
a) Diferencia entre los stubs de test:db y producción. supabase/tests/00_supabase_stubs.sql:52 da a `service_role` todos los privilegios sobre las tablas (`grant all ... to service_role` por defecto). Según Develop, en producción `service_role` no tiene privilegios en public (error 42501). No he podido confirmarlo porque no uso la clave secreta. Ningún test ni código actual depende de ese privilegio, así que no rompe nada. Aun así, test:db no representa bien producción para `service_role`.
   Propuesta: que el Orquestador lo anote en Decisiones de PROGRESS.md ("la app y los scripts no deben depender de privilegios de service_role sobre public") y, si se toca test:db, quitar `service_role` del `grant all` por defecto en una tarea futura.
b) supabase/seed/check.mts:103 — La consulta filtra con `.in("id", ids del seed)`. Por eso la rama "Casa inesperada" de verify.mts:85 nunca salta en la ejecución real (solo está cubierta por el test unitario). Tampoco se comprueba que el catálogo completo tenga entre 8 y 10 casas. Ahora mismo hay justo 9, pero si alguien crea más casas, `seed:check` no lo notará. Es una decisión razonable, porque más adelante habrá casas de otros anfitriones, pero conviene documentarla.
c) supabase/seed/seed.mts:108-114 — Si el email ya existe con otro rol, el seed cambia su contraseña y sus metadatos (`updateUserById`) antes de comprobar el rol, y después aborta. Como son cuentas `.test` del seed, el impacto es mínimo. Aun así, sería más limpio comprobar el rol en `profiles` antes de actualizar.
d) `seed:check` no puede confirmar que no sobren objetos en Storage, porque con la clave anon no se pueden listar. Esa garantía viene del diseño (rutas fijas, upsert y borrado de sobrantes), no de una comprobación.
e) El README pide Node 22.18 o superior para el type stripping, pero package.json no tiene un campo `engines`. Sería útil añadir `"engines": { "node": ">=22.18" }`.
f) docs/PROGRESS.md aparece modificado en el diff. Son las entradas de Decisiones y el estado 🔄 del Orquestador, no de Develop, así que no cuenta como cambio fuera de alcance.
```

## Iteración 2 — PASS

```
VEREDICTO: PASS
Tarea: T04 — Seed: casas, fotos, usuarios de prueba (iteración 2)
Checks: lint ✔ typecheck ✔ test ✔ (91/91) build ✔ test:db ✔ (133 comprobaciones) seed:check ✔
Reglas verificadas: H-02 ✔ D-01 ✔ D-02 ✔ D-03 ✔ D-04 ✔ D-05 ✔ D-06 n/a D-07 ✔ D-08 ✔

El fallo 1 de la iteración 1 (README.md:99) está corregido. `git diff` solo muestra que se borró la línea en blanco. La tabla de variables de README.md (líneas 94–101) vuelve a ser una sola, con cabecera, separador y las cinco filas: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SECRET_KEY`, `SEED_HOST_PASSWORD` y `SEED_GUEST_PASSWORD`. No hay más cambios en el árbol.

seed:check contra producción, solo lectura:
- El host y el guest inician sesión con el rol correcto.
- El catálogo, leído con la clave anon, tiene 9 casas y 19 fotos sin duplicados.
- Las 19 URLs públicas devuelven 200 y `image/webp`, y pesan menos de 200 KB.

No he ejecutado `npm run seed` ni ninguna escritura.

He revisado también el commit de la iteración 1 (da2feea). No contiene ningún secreto: la única coincidencia del patrón es un hash `integrity` de package-lock.json. El único archivo `.env*` versionado es `.env.example`.

Observaciones no bloqueantes de la iteración 1 que siguen abiertas (para PROGRESS o tareas futuras):
a) Diferencia entre los stubs de test:db y producción en los privilegios de `service_role` sobre public. Está en supabase/tests/00_supabase_stubs.sql:52. Convendría anotar en Decisiones de PROGRESS.md que ni la app ni los scripts deben depender de esos privilegios.
b) supabase/seed/check.mts:103: la consulta filtra por los IDs del seed. Por eso no detecta casas sobrantes en el catálogo y la rama "Casa inesperada" nunca se activa en la ejecución real.
c) supabase/seed/seed.mts:108-114: si el email ya existe con otro rol, el seed actualiza la contraseña y los metadatos antes de comprobar ese rol.
d) seed:check no puede confirmar que no sobren objetos en Storage, porque la clave anon no permite listarlos. Esa garantía depende de cómo está diseñado el seed.
e) Falta `"engines": { "node": ">=22.18" }` en package.json, y el README ya lo exige.
```
