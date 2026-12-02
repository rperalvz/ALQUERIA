# T06 — Catálogo + filtros

## Iteración 1 — PASS

VEREDICTO: PASS
Tarea: T06 — Catálogo + filtros (iteración 1)
Checks (los he ejecutado yo): lint ✔ (--max-warnings=0) · typecheck ✔ · test ✔ (16 archivos, 251 tests) · build ✔ (sin warnings; `/` aparece como Partial Prerender) · test:db ✔ (184 comprobaciones; 26 son de `20_catalog_availability.sql`)

Directrices
- D-01 ✔ Los cuatro checks pasan sin warnings.
- D-02 ✔ No hay `any`, `@ts-ignore` ni `eslint-disable` (grep en `src/`).
- D-03 ✔ `parseCatalogFilters` valida cada parámetro de la URL con zod en `src/lib/catalog/filters.ts` y nunca lanza. Los parámetros inválidos se ignoran con un aviso visible y los demás filtros se siguen aplicando. "Hoy" viene de `todayMadrid()`, que usa Europe/Madrid. Compruebo `check_in >= hoy`, `check_out > check_in`, fechas reales (rechaza 2027-02-31) y que lleguen las dos fechas.
- D-04 ✔ No hay secretos ni `service_role` en `src/`. El RPC se llama con el cliente de sesión (anon o authenticated).
- D-05 ✔ No hay tablas nuevas. La función no expone `bookings`: `anon` sigue sin poder leerla (probado en `test:db`).
- D-06 ✔ Todos los componentes de `src/components/catalog/` son Server Components, sin `"use client"`; el formulario es un `<form method="get">`. `Catalog`, que lee `searchParams` y cookies, va dentro de `<Suspense>` en `src/app/page.tsx`.
- D-07 ✔ Los errores de la consulta de casas, del RPC y de formato de las filas devuelven `{status:"error"}` y se muestra "No hemos podido cargar las casas…" (`role="alert"`). Si falla el RPC no se muestra un catálogo sin filtrar. Hay estado vacío. No hay `console.*`.
- D-08 ✔ Hay tests de `filters`, `conditions`, `houses`, `queries`, `dates`, `house-card` y `site`, más el test SQL.

Criterios de aceptación
- Tarjetas ✔ `house-card.tsx` muestra foto principal (placeholder "Sin foto"), título, provincia, precio/noche, capacidad, dormitorios y etiquetas Mascotas/Piscina/Wifi.
- Filtros ✔ Provincia, personas (`gte max_guests`), precio máximo (`lte price_per_night`), mascotas, piscina, wifi y fechas, combinables por AND y reflejados en la URL. Los tests de `conditions` y `queries` comprueban cada filtro y su combinación.
- Disponibilidad con `[)` y solo `confirmed` ✔ `test:db` cubre estos casos: sin solape, solape parcial por inicio y por fin, contenida, rango que contiene la reserva, mismas fechas, `check_in == check_out` ajeno (disponible, tanto por delante como por detrás), reservas consecutivas, reserva cancelada (disponible), casa sin reservas, fechas nulas y rango invertido. Vitest cubre la llamada al RPC, la exclusión de casas y los errores.
- Migración nueva ✔ `20261202140000_catalog_availability.sql` es un archivo nuevo y no edita las existentes. `private.unavailable_house_ids` es SECURITY DEFINER con `search_path=''` y operadores calificados con `pg_catalog`. El wrapper `public.unavailable_house_ids` es INVOKER con `search_path=''`. Hay `revoke all` y `grant` solo a anon y authenticated; `service_role` y PUBLIC no tienen EXECUTE; anon y authenticated no tienen USAGE en `private`. No depende de `service_role`.
- Cambio de nombre ✔ `SITE_NAME = "Alquería"`. En `src/` solo `SITE_DESCRIPTION` contiene "casas rurales". El `<title>` renderizado es "Alquería" en todas las rutas que probé. El README conserva "Reserva de casas rurales" como descripción, no como título.

Mutaciones de la migración
Las hice sobre una copia en el scratchpad y `test:db` detectó las 10:
1. `'[]'` en el rango de la reserva: falla "check_in nuevo == check_out ajeno".
2. `'[]'` en el rango pedido: falla "check_out nuevo == check_in ajeno".
3. Quitar `status = 'confirmed'`: falla el test de solape parcial.
4. Quitar `search_path` de la función privada: falla la comprobación de estructura.
5. Quitar `search_path` del wrapper: falla "funciones de public: todas con search_path vacío" en `10_rls_and_rules.sql`.
6. Dar EXECUTE a PUBLIC en la función privada: falla la comprobación de privilegios.
7. Dar EXECUTE a PUBLIC y `service_role` en el wrapper: falla la comprobación de privilegios.
8. Quitar SECURITY DEFINER: error `permission denied for table bookings`.
9. Quitar la guarda de rango inválido: falla "fechas nulas no devuelven casas".
10. Quitar `distinct`: falla el test de solape parcial por el final.
El árbol del repositorio no se tocó: `git status` es idéntico al inicial.

Comprobación en vivo (`next start` contra producción, ya cerrado)
- `/` lista las casas del seed con sus fotos (9 provincias, 1 casa cada una; fotos con ruta `<house_id>/<n>.webp`).
- Los filtros por provincia, precio y wifi responden con 200.
- Los parámetros basura (`guests=abc`, `max_price=-3`, `pets=maybe`, fechas inválidas) devuelven 200 y un aviso "Algunos filtros no se han aplicado".
- Un filtro sin resultados muestra el estado vacío.
- Con fechas válidas sale el error controlado, como se esperaba mientras la migración no esté aplicada: `public.unavailable_house_ids` no existe aún en producción (consultado por MCP en solo lectura).

Observaciones, sin consecuencias para el veredicto
- Las tarjetas enlazan a `/casas/<id>`, que da 404 hasta T07, como estaba previsto.
- La migración aún no está aplicada en producción: el usuario debe pegarla en el SQL Editor para que funcione el filtro de fechas.
