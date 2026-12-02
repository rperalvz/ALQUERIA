# T14 — Subida de fotos

## Iteración 1 — FAIL

VEREDICTO: FAIL
Tarea: T14 — (Opcional) Subida de fotos por el anfitrión
Checks: lint ✔ typecheck ✔ test ✔ (68 archivos, 928 tests) build ✔ (ruta /anfitrion/casas/[id]/fotos presente) test:db ✔ (376 comprobaciones)

Las políticas de la migración son correctas: no he encontrado ninguna forma de escribir fuera de las carpetas propias. Los fallos son de cobertura de tests de las políticas y de la limpieza ante fallos en la action.

FALLOS

1. [Criterio 1 / D-08] supabase/tests/90_storage_photos.sql: seis mutaciones de la migración sobrevivieron, es decir, `test:db` sigue en verde con la cláusula eliminada. El criterio exige probar «solo a carpetas de sus casas» en `test:db`.
   Mutaciones sobre copias en el scratchpad, una por cláusula. 21 caen y estas sobreviven:
   a. INSERT sin el ancla `^` de la regex. Con ella quitada, `<casaA>/<uuid>/<uuid>.webp` (subcarpeta con nombre uuid) se acepta. El test «subcarpeta» usa `sub/`, que no es un uuid, y no lo detecta.
   b. INSERT con `~*` (regex insensible a mayúsculas). El test «mayúsculas» usa `upper(tests.photo(...))`, que también pone en mayúsculas la carpeta. Lo rechaza por la comprobación de la casa, no por la regex, así que no discrimina.
   c. INSERT con `\.webp` sin escapar (`.webp`). No hay ningún test con un carácter cualquiera en lugar del punto, por ejemplo `<uuid>Xwebp`.
   d. SELECT sin `bucket_id = 'house-photos'`, y DELETE sin `bucket_id = 'house-photos'`. El test «tampoco se ve ni se borra nada de otros buckets» es vacuo: `otro-bucket` no contiene ningún objeto, así que `count = 0` se cumple siempre.
   e. DELETE sin `h.host_id = auth.uid()`, y DELETE sin `h.id::text = foldername[1]`. Los enmascara la política SELECT, porque un DELETE con WHERE también la exige. Solo se prueba la política SELECT en estos casos. La política DELETE por sí sola no está probada, y un `DELETE` sin columnas en el WHERE solo pasa por ella.
   Comprobado: con una prueba extra en el scratchpad, `delete from storage.objects where true` ejecutado por host2 con objetos de casaB, `del_no_owner` y `del_no_folder` caen con la migración real y pasan sin ella.
   Corrección en `90_storage_photos.sql`:
   - Añadir al INSERT un caso `<casaA>/<uuid>/<uuid>.webp`.
   - Añadir un caso con solo el nombre del archivo en mayúsculas (`<casaA>/AAAAAAAA-0000-4000-8000-000000000009.webp`) y otro con el punto sustituido (`<casaA>/<uuid>xwebp`).
   - Añadir un caso de traversal: `<casaA>/../<casaB>/<uuid>.webp` debe fallar con 42501. Lo pedía el encargo y no está en el test. Con la migración actual ya se rechaza.
   - Insertar como administrador un objeto en `otro-bucket` con nombre `<casaA>/<uuid>.webp` y comprobar que el host propietario no lo ve ni lo borra.
   - Probar el DELETE sin referencia a columnas, por ejemplo `delete ... where true`. Host2 solo debe borrar sus `.webp` directos, y host1 no debe borrar nada en otros buckets.

2. [Criterio 4 / D-07] src/lib/houses/photo-actions.ts:38-40 — `registerPhotoAction` no limpia el objeto si falla la lectura del perfil. Si `getCurrentUser()` lanza, devuelve `profileUnavailable` sin llamar a `registerPhoto`, que es quien borra el objeto. El objeto ya estaba subido, así que queda huérfano y el mensaje no lo avisa. El test src/lib/houses/photo-actions.test.ts:74-79 fija ese comportamiento.
   Corrección: en ese caso, intentar borrar el objeto con la ruta validada. Por ejemplo, pasar `user: null` a `registerPhoto`, que ya hace `fail(signInRequired)` con limpieza y aviso `orphanLeft`, o exportar un helper de limpieza en `photo-manage.ts`. Ajustar el mensaje y actualizar el test para comprobar la limpieza.

3. [Criterio 4] src/lib/houses/photo-manage.ts:91-95 (`fail`) — puede dejar una fila rota. `fail` borra el objeto de la ruta que envía el cliente, y esa ruta puede ser la de una foto ya registrada. `house_photos.path` no es UNIQUE y el registro duplicado se acepta salvo en dos casos: con 10 fotos devuelve `limitReached`, y un INSERT que falla (RLS o UNIQUE de posición) devuelve el error. En ambos, `fail` borra el objeto de una fila existente y la deja rota (un host con su propia sesión, o un reenvío del cliente). La zod comprueba el formato de la ruta, no que sea nueva.
   Corrección: antes de borrar en `fail`, comprobar que no existe ninguna fila de `house_photos` con ese `path` (select por `path`) y no borrar el objeto si existe. Añadir un test: registrar con una ruta ya registrada y casa llena debe dejar el objeto intacto.

DIRECTRICES
D-01 ✔. D-02 ✔ (sin `any`, `@ts-ignore` ni `eslint-disable`). D-03 ✔ (`registerPhotoSchema` con `z.guid()` y ruta exacta `<houseId>/<uuid>.webp` en minúsculas; `deletePhotoSchema`). D-04 ✔ (sin `service_role` en `src/`; el cliente del navegador solo usa la clave anónima). D-05 ✔ (sin tablas nuevas; políticas en migración). D-06 ✔ (`"use client"` solo en `photo-uploader` y `delete-photo-form`). D-07 ✘ (fallo 2; sin `console.*`). D-08 ✘ (fallo 1, tests de políticas incompletos).

CRITERIOS
- 1 ✘ (fallo 1). El comportamiento real es correcto: otro host, guest y anon no escriben, no ven ni borran. H-01 en `house_photos` está probado.
- 2 ✔ (bucket 2 MB y `image/webp` probado; el cliente convierte a WebP ≤ 1280 px con calidad decreciente).
- 3 ✔ (límite de 10 en cliente y action; `revalidatePath` de ficha, catálogo y paneles; no hay `use cache`; la portada es la de menor `position`).
- 4 ✘ (fallos 2 y 3). El orden subir → registrar → borrar el objeto si falla es correcto; borrar fila → objeto, con aviso de huérfano, también.
- 5 ✔ salvo lo indicado.
- 6 ✔ (migración aplicada dos veces seguidas en el contenedor sin errores y 376 tests en verde; `begin/commit`; migraciones anteriores intactas; `sharp` sigue en `devDependencies`; `package.json` sin cambios).
- 7 ✔.

CÓMO LO HE COMPROBADO
- Los cuatro checks y `test:db` en el árbol real.
- Mutaciones de la migración en copias del scratchpad ejecutando `run.sh`, una por cláusula de INSERT, SELECT y DELETE, más límites del bucket y política UPDATE añadida.
- La política UPDATE añadida y las variantes `to public` caen en el test de políticas. Tras repararlas, la mutación de `UPDATE storage.buckets` y las de tamaño y mime también caen.
- Con la migración real, mis tests extra pasan: traversal, subcarpeta con uuid, nombre de archivo en mayúsculas y `delete ... where true` por host2.
- Lectura completa de `photo-manage`, `photo-actions`, `photo-upload`, `photo-convert`, `photo-schema`, los componentes y la página.

OBSERVACIONES
- (b) Fidelidad del stub: no dispongo de las herramientas `mcp__supabase__*` en esta sesión, así que no he podido comparar con producción ni contrastar con la documentación. `storage.foldername` coincide con la definición que conozco de Supabase. Las columnas del stub (`id`, `bucket_id`, `name`, `owner_id`, `created_at`, `file_size_limit`, `allowed_mime_types`) son un subconjunto válido de las reales. Que `storage-api` haga INSERT ... RETURNING y DELETE con WHERE (por eso la política SELECT) y no use UPDATE sin `upsert` no se puede verificar aquí. Antes de dar la tarea por cerrada en producción, haga la prueba funcional que describe la cabecera de la migración, con las comprobaciones `select` posteriores.
- Mutación de la regex de DELETE: eliminar la regex o ensanchar su profundidad no rompe ningún test porque la política SELECT la duplica. No es un fallo, es defensa en profundidad.
- Si se reenvía el registro tras un `catch` por red, el cliente no limpia el objeto. Es una decisión documentada y consciente, y la acepto.

## Iteración 2 — PASS

VEREDICTO: PASS
Tarea: T14 — (Opcional) Subida de fotos por el anfitrión (iteración 2)
Checks: lint ✔ typecheck ✔ test ✔ (68 archivos, 931 tests) build ✔ test:db ✔ (384 comprobaciones)
Reglas verificadas: H-01 ✔ (políticas de `storage.objects` y filas de `house_photos`, solo el anfitrión propietario) · criterios de T14 1–7 ✔

Verificación de los 3 fallos de la iteración 1
1. Cobertura de las políticas de Storage ✔. Repetí las 24 mutaciones de la migración sobre copias del scratchpad. Ahora cae todo lo que sobrevivía antes:
   - INSERT sin ancla `^` cae en «subcarpeta con nombre de uuid».
   - INSERT con `~*` cae en «uuid de archivo en mayúsculas con la carpeta en minúsculas».
   - INSERT con el punto sin escapar cae en «el punto de .webp es literal».
   - SELECT sin `bucket_id` cae en «no ve un objeto de otro bucket aunque se llame <su casa>/<uuid>.webp».
   - DELETE sin `bucket_id`, sin `host_id` y sin la comprobación de carpeta cae en los `delete ... where true` de host1 y host2.
   - Las demás (variantes `to public`, UPDATE añadido, límites del bucket y `UPDATE storage.buckets` neutralizado) siguen cayendo.
   - Se añadieron los casos de traversal y de nombre en mayúsculas, y se eliminó el test vacuo de otros buckets.
2. `registerPhotoAction` con perfil ilegible ✔. Llama a `registerPhoto({ user: null, profileUnavailable: true })`, que limpia el objeto y avisa con `orphanLeft` si no puede. Dos mutaciones lo confirman: ponerlo a `false` rompe el test de `photo-actions`, y quitar la rama `profileUnavailable` de `registerPhoto` rompe «con el perfil ilegible rechaza pero borra el objeto subido».
3. Fila rota por ruta ya registrada ✔. `discardUnusedObject` consulta `house_photos` por `path` antes de borrar. Si ya hay fila o no puede comprobarlo, no borra, y en el segundo caso avisa. Eliminar la comprobación de fila existente rompe «una ruta ya registrada nunca pierde su objeto».

Regresiones
- En el flujo normal no quedan huérfanos. Los tests de la iteración 1 siguen verdes: undécima foto, UNIQUE agotado, INSERT con RLS, casa ajena, sin sesión y fallo al leer casa o fotos borran el objeto (`objects.has(PATH)` es false), y la ruta nueva no tiene fila.
- La consulta por `path` funciona para cualquier rol porque la lectura de `house_photos` es pública.
- Sin cambios en la migración; mismas directrices D-01..D-08 que en la iteración 1, sin `any` ni `console.*`.

Observaciones, no bloquean
- Mutación superviviente: el DELETE con la regex sin la extensión (`^[^/]+/[^/]+$`) no rompe ningún test. La política SELECT sigue exigiendo `.webp` para borrar con WHERE, y el bucket solo admite `.webp`. Solo afectaría a un objeto no-`.webp` en la carpeta de una casa propia y no abre acceso a carpetas ajenas, así que no incumple «solo carpetas de sus casas».
- Sigue sin poder contrastarse el stub de `storage` con producción (sin herramientas `mcp__supabase__*` en la sesión de Testing). Haga la prueba funcional de la cabecera de la migración con las comprobaciones `select` posteriores.
