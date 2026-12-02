-- =============================================================================
-- T14 — Storage: subida y borrado de fotos por el anfitrión
-- -----------------------------------------------------------------------------
-- El anfitrión sube desde el navegador, con su sesión, a
-- `house-photos/<house_id>/<uuid>.webp`. Esta migración:
--
--   1. Limita el bucket `house-photos` a `image/webp` y 2 MB por objeto (la app
--      reduce la imagen a WebP de 1280 px como máximo antes de subirla; el
--      bucket lo garantiza aunque alguien se salte la app).
--   2. Añade políticas a `storage.objects` (RLS ya activado por Supabase) para
--      `authenticated`, solo en este bucket y solo en carpetas de casas cuyo
--      `host_id` es `auth.uid()`:
--        * INSERT: ruta exacta `<house_id>/<uuid>.webp` (sin subcarpetas ni
--          otros nombres). Sin UPDATE: la app nunca sube con `upsert`.
--        * DELETE: un objeto `.webp` directamente dentro de la carpeta de una
--          casa suya (admite también los `<n>.webp` del seed).
--        * SELECT: la misma condición que DELETE. No hace falta para ver las
--          fotos (el bucket es público: se sirven por URL sin pasar por RLS);
--          Postgres lo exige para borrar (DELETE con WHERE/RETURNING lee la
--          fila) y para que la API de Storage devuelva el objeto recién subido.
--          Solo expone al anfitrión sus propios objetos.
--
-- El id de la carpeta se compara como TEXTO con houses.id::text: no se convierte
-- nunca a uuid un texto arbitrario (fallaría con 22P02 en lugar de rechazar).
-- El rol host no se comprueba aparte: solo un host puede ser `host_id` de una
-- casa (política de INSERT de public.houses) y el rol es inmutable.
--
-- Nada de esto cambia las políticas de las tablas de `public` (house_photos ya
-- exige al host propietario para insertar, editar y borrar filas).
--
-- Aplicar en el SQL Editor de Supabase pegando el archivo entero. Es idempotente.
--
-- Comprobaciones posteriores (SQL Editor, solo lectura):
--
--   -- Límites del bucket: public = true, 2097152 y {image/webp}
--   select id, public, file_size_limit, allowed_mime_types
--   from storage.buckets where id = 'house-photos';
--
--   -- Las tres políticas, solo para authenticated y sin ninguna de UPDATE
--   select policyname, cmd, roles
--   from pg_policies
--   where schemaname = 'storage' and tablename = 'objects'
--     and policyname like 'house-photos:%'
--   order by cmd;
--
--   -- RLS activado en storage.objects (relrowsecurity = true)
--   select relrowsecurity from pg_class where oid = 'storage.objects'::regclass;
--
-- Prueba funcional (con la app, como el anfitrión de prueba): subir una foto en
-- /anfitrion/casas/<id>/fotos, verla en la ficha y borrarla. Como inquilino o
-- visitante, subir a esa carpeta con la API de Storage debe dar 403.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Límites del bucket
-- -----------------------------------------------------------------------------
update storage.buckets
set file_size_limit    = 2097152,            -- 2 MB
    allowed_mime_types = array['image/webp']
where id = 'house-photos';

-- -----------------------------------------------------------------------------
-- 2. Políticas de storage.objects
-- -----------------------------------------------------------------------------
drop policy if exists "house-photos: el anfitrión sube fotos a sus casas" on storage.objects;
drop policy if exists "house-photos: el anfitrión ve los objetos de sus casas" on storage.objects;
drop policy if exists "house-photos: el anfitrión borra fotos de sus casas" on storage.objects;

-- Subir: ruta exacta <house_id>/<uuid>.webp, a la carpeta de una casa propia.
create policy "house-photos: el anfitrión sube fotos a sus casas"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'house-photos'
    and objects.name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$'
    and exists (
      select 1
      from public.houses h
      where h.host_id = (select auth.uid())
        and h.id::text = (storage.foldername(objects.name))[1]
    )
  );

-- Ver (solo sus propios objetos; necesario para borrar y para devolver lo subido).
create policy "house-photos: el anfitrión ve los objetos de sus casas"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'house-photos'
    and objects.name ~ '^[^/]+/[^/]+\.webp$'
    and exists (
      select 1
      from public.houses h
      where h.host_id = (select auth.uid())
        and h.id::text = (storage.foldername(objects.name))[1]
    )
  );

-- Borrar: un .webp directamente dentro de la carpeta de una casa propia.
create policy "house-photos: el anfitrión borra fotos de sus casas"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'house-photos'
    and objects.name ~ '^[^/]+/[^/]+\.webp$'
    and exists (
      select 1
      from public.houses h
      where h.host_id = (select auth.uid())
        and h.id::text = (storage.foldername(objects.name))[1]
    )
  );

commit;
