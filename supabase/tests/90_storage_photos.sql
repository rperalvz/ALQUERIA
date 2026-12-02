-- =============================================================================
-- Tests de la subida de fotos (T14). SOLO PARA TESTS LOCALES.
-- -----------------------------------------------------------------------------
-- Se ejecuta con supabase/tests/run.sh después de los stubs y las migraciones.
-- Todo ocurre dentro de una transacción que se deshace al final.
--
-- Demuestra el criterio «solo a carpetas de sus casas» de storage.objects
-- (supabase/migrations/20261203100000_storage_photo_policies.sql):
--   1. Límites del bucket (2 MB, image/webp, público) y políticas (solo
--      authenticated; sin UPDATE).
--   2. El host propietario sube a la carpeta de su casa (con RETURNING, como
--      hace la API de Storage) y ve sus objetos.
--   3. Otro host, un guest y anon no pueden subir ni ver ni borrar.
--   4. Rutas no permitidas: subcarpetas, otros nombres, otra extensión,
--      mayúsculas, sin carpeta, carpeta que no es una casa o no es un uuid
--      (sin error 22P02), otro bucket.
--   5. Borrar: el propietario borra en su carpeta (incluidos los `<n>.webp`
--      del seed); nadie más, ni en subcarpetas.
--   6. Sin UPDATE (no hay upsert).
--   7. Las filas de house_photos (H-01) las gestiona solo el host propietario.
-- =============================================================================

begin;

create schema tests;
grant usage on schema tests to public;

create table tests.ids (name text primary key, id uuid not null unique);
grant select on tests.ids to public;

insert into tests.ids (name, id) values
  ('host1',  '11111111-1111-1111-1111-111111111111'),
  ('host2',  '22222222-2222-2222-2222-222222222222'),
  ('guest1', '33333333-3333-3333-3333-333333333333'),
  -- Casas de host1 (casaA) y host2 (casaB); y un uuid que no es de ninguna casa.
  ('casaA',  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  ('casaB',  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
  ('nocasa', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc');

create function tests.id(p_name text) returns uuid
language sql stable as $$
  select id from tests.ids where name = p_name
$$;

-- Cuántas filas devuelve (o afecta, con RETURNING) una sentencia, con el rol actual.
create function tests.count_sql(p_sql text) returns bigint
language plpgsql as $$
declare
  v_count bigint;
begin
  execute 'with r as (' || p_sql || ' returning 1) select count(*) from r' into v_count;
  return v_count;
end;
$$;

create function tests.login(p_name text) returns void
language plpgsql as $$
begin
  if p_name = 'anon' then
    perform set_config('role', 'anon', true);
    perform set_config('request.jwt.claim.sub', '', true);
  else
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claim.sub', tests.id(p_name)::text, true);
  end if;
end;
$$;

create function tests.logout() returns void
language plpgsql as $$
begin
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claim.sub', '', true);
end;
$$;

create function tests.ok(p_condition boolean, p_label text) returns void
language plpgsql as $$
begin
  if p_condition is not true then
    raise exception 'FALLO %: la condición no se cumple', p_label;
  end if;
  raise notice 'ok - %', p_label;
end;
$$;

create function tests.lives(p_sql text, p_label text) returns void
language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    raise exception 'FALLO %: error inesperado % (%)', p_label, sqlstate, sqlerrm;
  end;
  raise notice 'ok - %', p_label;
end;
$$;

create function tests.throws(
  p_sql text, p_sqlstate text, p_label text, p_message_like text default null
) returns void
language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlstate <> p_sqlstate then
      raise exception 'FALLO %: se esperaba SQLSTATE % y se obtuvo % (%)',
        p_label, p_sqlstate, sqlstate, sqlerrm;
    end if;
    if p_message_like is not null and sqlerrm not ilike p_message_like then
      raise exception 'FALLO %: mensaje inesperado "%" (se esperaba "%")',
        p_label, sqlerrm, p_message_like;
    end if;
    raise notice 'ok - %', p_label;
    return;
  end;
  raise exception 'FALLO %: la sentencia no falló (se esperaba SQLSTATE %)',
    p_label, p_sqlstate;
end;
$$;



insert into auth.users (id, email, raw_user_meta_data) values
  (tests.id('host1'),  'host1@test.local',  '{"full_name": "Hugo Host",   "role": "host"}'),
  (tests.id('host2'),  'host2@test.local',  '{"full_name": "Helena Host", "role": "host"}'),
  (tests.id('guest1'), 'guest1@test.local', '{"full_name": "Gema Guest",  "role": "guest"}');

insert into public.houses (id, host_id, title, province, price_per_night, max_guests, bedrooms) values
  (tests.id('casaA'), tests.id('host1'), 'Casa A', 'Teruel', 80, 4, 2),
  (tests.id('casaB'), tests.id('host2'), 'Casa B', 'Girona', 90, 4, 2);

insert into storage.buckets (id, name, public) values ('otro-bucket', 'otro-bucket', true);

-- uuids de archivo de prueba
create function tests.photo(p_house text, p_n int default 1) returns text
language sql stable as $$
  select tests.id(p_house)::text || '/00000000-0000-4000-8000-00000000000' || p_n || '.webp'
$$;

-- -----------------------------------------------------------------------------
-- 1. Bucket y políticas
-- -----------------------------------------------------------------------------
select tests.ok(
  (select public and file_size_limit = 2097152 and allowed_mime_types = array['image/webp']
     from storage.buckets where id = 'house-photos'),
  'el bucket house-photos es público, de 2 MB como máximo y solo admite image/webp'
);
select tests.ok(
  (select count(*) from pg_policies
     where schemaname = 'storage' and tablename = 'objects'
       and policyname like 'house-photos:%'
       and roles = '{authenticated}') = 3
  and not exists (select 1 from pg_policies
     where schemaname = 'storage' and tablename = 'objects' and cmd in ('UPDATE', 'ALL')),
  'tres políticas de Storage solo para authenticated y ninguna de UPDATE (ni ALL)'
);

-- -----------------------------------------------------------------------------
-- 2. El host propietario sube a la carpeta de su casa
-- -----------------------------------------------------------------------------
select tests.login('host1');
select tests.lives(
  format($$insert into storage.objects (bucket_id, name) values ('house-photos', %L) returning id$$,
         tests.photo('casaA', 1)),
  'el host sube <house_id>/<uuid>.webp a su casa (con RETURNING)'
);
select tests.lives(
  format($$insert into storage.objects (bucket_id, name) values ('house-photos', %L)$$,
         tests.photo('casaA', 2)),
  'el host sube una segunda foto a su casa'
);
select tests.ok(
  (select count(*) from storage.objects where bucket_id = 'house-photos') = 2,
  'el host ve sus dos objetos'
);
select tests.logout();

-- Objetos de otro anfitrión y del seed (los crea el administrador).
insert into storage.objects (bucket_id, name) values
  ('house-photos', tests.photo('casaB', 1)),
  ('house-photos', tests.id('casaA')::text || '/0.webp'),
  ('house-photos', tests.id('casaA')::text || '/sub/1.webp');

select tests.login('host1');
select tests.ok(
  (select count(*) from storage.objects where bucket_id = 'house-photos') = 3
  and not exists (select 1 from storage.objects where name like tests.id('casaB')::text || '/%'),
  'el host ve los objetos de su casa (también el 0.webp del seed y no los de subcarpetas ni los de otra casa)'
);
select tests.logout();

-- -----------------------------------------------------------------------------
-- 3. Otro host, un guest y anon
-- -----------------------------------------------------------------------------
select tests.login('host2');
select tests.throws(
  format($$insert into storage.objects (bucket_id, name) values ('house-photos', %L)$$,
         tests.photo('casaA', 3)),
  '42501', 'otro host no puede subir a la carpeta de una casa ajena'
);
select tests.ok(
  (select count(*) from storage.objects where bucket_id = 'house-photos') = 1
  and (select name from storage.objects where bucket_id = 'house-photos') = tests.photo('casaB', 1),
  'otro host solo ve los objetos de su propia casa'
);
select tests.ok(
  tests.count_sql(format($$delete from storage.objects where name = %L$$, tests.photo('casaA', 1))) = 0,
  'otro host no borra fotos de una casa ajena'
);
select tests.logout();

select tests.login('guest1');
select tests.throws(
  format($$insert into storage.objects (bucket_id, name) values ('house-photos', %L)$$,
         tests.photo('casaA', 3)),
  '42501', 'un guest no puede subir fotos'
);
select tests.ok(
  (select count(*) from storage.objects) = 0
  and tests.count_sql(format($$delete from storage.objects where name = %L$$, tests.photo('casaA', 1))) = 0,
  'un guest no ve ni borra objetos'
);
select tests.logout();

select tests.login('anon');
select tests.throws(
  format($$insert into storage.objects (bucket_id, name) values ('house-photos', %L)$$,
         tests.photo('casaA', 3)),
  '42501', 'anon no puede subir fotos'
);
select tests.ok(
  (select count(*) from storage.objects) = 0
  and tests.count_sql(format($$delete from storage.objects where name = %L$$, tests.photo('casaA', 1))) = 0,
  'anon no ve ni borra objetos por la API (las fotos se sirven por URL pública)'
);
select tests.logout();

-- -----------------------------------------------------------------------------
-- 4. Rutas no permitidas, incluso en la carpeta de una casa propia
-- -----------------------------------------------------------------------------
select tests.login('host1');
select tests.throws(
  format($$insert into storage.objects (bucket_id, name) values ('house-photos', %L)$$,
         tests.id('casaA')::text || '/sub/00000000-0000-4000-8000-000000000009.webp'),
  '42501', 'una subcarpeta dentro de la carpeta de la casa se rechaza'
);
select tests.throws(
  format($$insert into storage.objects (bucket_id, name) values ('house-photos', %L)$$,
         tests.id('casaA')::text || '/foto.webp'),
  '42501', 'un nombre que no es un uuid se rechaza'
);
select tests.throws(
  format($$insert into storage.objects (bucket_id, name) values ('house-photos', %L)$$,
         tests.id('casaA')::text || '/3.webp'),
  '42501', 'el estilo del seed (<n>.webp) no se admite al subir'
);
select tests.throws(
  format($$insert into storage.objects (bucket_id, name) values ('house-photos', %L)$$,
         tests.id('casaA')::text || '/00000000-0000-4000-8000-000000000009.png'),
  '42501', 'otra extensión se rechaza'
);
select tests.throws(
  format($$insert into storage.objects (bucket_id, name) values ('house-photos', %L)$$,
         upper(tests.photo('casaA', 9))),
  '42501', 'un uuid de carpeta en mayúsculas se rechaza'
);
select tests.throws(
  format($$insert into storage.objects (bucket_id, name) values ('house-photos', %L)$$,
         tests.id('casaA')::text || '/00000000-0000-4000-8000-000000000009.webp.webp'),
  '42501', 'una doble extensión se rechaza'
);
select tests.throws(
  $$insert into storage.objects (bucket_id, name) values ('house-photos', '00000000-0000-4000-8000-000000000009.webp')$$,
  '42501', 'un archivo en la raíz del bucket (sin carpeta) se rechaza'
);
select tests.throws(
  format($$insert into storage.objects (bucket_id, name) values ('house-photos', %L)$$,
         tests.id('casaA')::text || '/00000000-0000-4000-8000-000000000008/00000000-0000-4000-8000-000000000009.webp'),
  '42501', 'una subcarpeta con nombre de uuid dentro de la carpeta de la casa se rechaza (regex anclada)'
);
select tests.throws(
  format($$insert into storage.objects (bucket_id, name) values ('house-photos', %L)$$,
         tests.id('casaA')::text || '/ABCDEF00-0000-4000-8000-00000000000A.webp'),
  '42501', 'un uuid de archivo en mayúsculas (con la carpeta en minúsculas) se rechaza'
);
select tests.throws(
  format($$insert into storage.objects (bucket_id, name) values ('house-photos', %L)$$,
         tests.id('casaA')::text || '/00000000-0000-4000-8000-000000000009xwebp'),
  '42501', 'el punto de «.webp» es literal: otro carácter en su lugar se rechaza'
);
select tests.throws(
  format($$insert into storage.objects (bucket_id, name) values ('house-photos', %L)$$,
         tests.id('casaA')::text || '/../' || tests.id('casaB')::text
           || '/00000000-0000-4000-8000-000000000009.webp'),
  '42501', 'un recorrido de carpetas (../) hacia la casa de otro se rechaza'
);
select tests.throws(
  format($$insert into storage.objects (bucket_id, name) values ('house-photos', %L)$$,
         tests.photo('nocasa', 1)),
  '42501', 'una carpeta con uuid que no es ninguna casa se rechaza'
);
select tests.throws(
  $$insert into storage.objects (bucket_id, name) values ('house-photos', 'no-es-uuid/00000000-0000-4000-8000-000000000009.webp')$$,
  '42501', 'una carpeta que no es un uuid se rechaza (RLS, sin error de conversión 22P02)'
);
select tests.throws(
  format($$insert into storage.objects (bucket_id, name) values ('otro-bucket', %L)$$,
         tests.photo('casaA', 9)),
  '42501', 'las políticas no dan acceso a otros buckets'
);
select tests.logout();

-- -----------------------------------------------------------------------------
-- 5. Borrar
-- -----------------------------------------------------------------------------
select tests.login('host1');
select tests.ok(
  tests.count_sql(format($$delete from storage.objects where name = %L$$, tests.photo('casaA', 1))) = 1,
  'el host borra una foto de su casa'
);
select tests.ok(
  tests.count_sql(format($$delete from storage.objects where name = %L$$,
                         tests.id('casaA')::text || '/0.webp')) = 1,
  'el host borra una foto del seed (<n>.webp) de su casa'
);
select tests.ok(
  tests.count_sql(format($$delete from storage.objects where name = %L$$,
                         tests.id('casaA')::text || '/sub/1.webp')) = 0,
  'un objeto en una subcarpeta no se puede borrar'
);
select tests.ok(
  tests.count_sql(format($$delete from storage.objects where name = %L$$, tests.photo('casaB', 1))) = 0,
  'el host no borra fotos de la casa de otro'
);
select tests.logout();
select tests.ok(
  (select count(*) from storage.objects where bucket_id = 'house-photos') = 3,
  'tras los borrados quedan la foto 2 de la casa A, la de la casa B y la de la subcarpeta'
);

-- -----------------------------------------------------------------------------
-- 6. Sin UPDATE (la app no usa upsert)
-- -----------------------------------------------------------------------------
select tests.login('host1');
select tests.ok(
  tests.count_sql(format($$update storage.objects set name = %L where name = %L$$,
                         tests.photo('casaA', 5), tests.photo('casaA', 2))) = 0,
  'el host no puede renombrar ni sobrescribir (no hay política de UPDATE)'
);
select tests.logout();

-- -----------------------------------------------------------------------------
-- 6b. Otros buckets y DELETE sin referencias a columnas
-- -----------------------------------------------------------------------------
-- Un DELETE con WHERE sobre columnas también exige la política SELECT, que
-- enmascara fallos de la de DELETE. Con `where true` solo actúa la de DELETE.
insert into storage.objects (bucket_id, name) values
  ('otro-bucket', tests.photo('casaA', 7)),
  ('house-photos', tests.id('casaB')::text || '/0.webp'),
  ('house-photos', tests.id('casaB')::text || '/sub/x.webp');

select tests.login('host1');
select tests.ok(
  (select count(*) from storage.objects where bucket_id = 'otro-bucket') = 0,
  'el host no ve un objeto de otro bucket aunque se llame <su casa>/<uuid>.webp'
);
select tests.ok(
  tests.count_sql($$delete from storage.objects where bucket_id = 'otro-bucket'$$) = 0,
  'el host no borra un objeto de otro bucket aunque se llame <su casa>/<uuid>.webp'
);
select tests.logout();

select tests.login('host2');
select tests.ok(
  tests.count_sql($$delete from storage.objects where true$$) = 2,
  'DELETE sin condiciones como host2: solo sus dos .webp directos (ni los de otra casa, ni subcarpetas, ni otros buckets)'
);
select tests.logout();

select tests.login('host1');
select tests.ok(
  tests.count_sql($$delete from storage.objects where true$$) = 1,
  'DELETE sin condiciones como host1: solo su .webp directo (ni subcarpetas, ni otros buckets)'
);
select tests.logout();

select tests.ok(
  (select count(*) from storage.objects) = 3
  and (select count(*) from storage.objects where bucket_id = 'otro-bucket') = 1,
  'quedan solo las dos subcarpetas y el objeto del otro bucket'
);

-- -----------------------------------------------------------------------------
-- 7. Filas de house_photos (H-01) con el flujo de la app
-- -----------------------------------------------------------------------------
select tests.login('host1');
select tests.lives(
  format($$insert into public.house_photos (house_id, path, position) values (%L, %L, 0)$$,
         tests.id('casaA'), tests.photo('casaA', 2)),
  'H-01: el host registra la foto subida en house_photos'
);
select tests.throws(
  format($$insert into public.house_photos (house_id, path, position) values (%L, %L, 0)$$,
         tests.id('casaA'), tests.photo('casaA', 3)),
  '23505', 'dos fotos con la misma position chocan (UNIQUE): la app reintenta con la siguiente', '%house_id_position_key%'
);
select tests.throws(
  format($$insert into public.house_photos (house_id, path, position) values (%L, %L, 0)$$,
         tests.id('casaB'), tests.photo('casaB', 2)),
  '42501', 'H-01: el host no registra fotos en la casa de otro'
);
select tests.logout();

select tests.login('host2');
select tests.ok(
  tests.count_sql(format($$delete from public.house_photos where house_id = %L$$, tests.id('casaA'))) = 0,
  'H-01: otro host no borra las filas de house_photos de una casa ajena'
);
select tests.logout();

select tests.login('host1');
select tests.ok(
  tests.count_sql(format($$delete from public.house_photos where house_id = %L$$, tests.id('casaA'))) = 1,
  'H-01: el host borra la fila de la foto de su casa'
);
select tests.logout();

select tests.login('guest1');
select tests.throws(
  format($$insert into public.house_photos (house_id, path, position) values (%L, %L, 1)$$,
         tests.id('casaA'), tests.photo('casaA', 2)),
  '42501', 'H-01: un guest no registra fotos'
);
select tests.logout();

rollback;
