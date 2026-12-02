-- =============================================================================
-- Tests de publicar casa (T11). SOLO PARA TESTS LOCALES.
-- -----------------------------------------------------------------------------
-- Se ejecuta con supabase/tests/run.sh después de los stubs y las migraciones.
-- Todo ocurre dentro de una transacción que se deshace al final.
--
-- 10_rls_and_rules.sql ya cubre H-01 (un host crea la suya; no a nombre de otro;
-- un guest y anon no crean) y los CHECK de H-02 con INSERT genéricos. Aquí se
-- prueba lo que hace /anfitrion/casas/nueva (src/lib/houses/publish.ts):
--   1. El INSERT exacto de la app (sin host_id ni id, con RETURNING id), como
--      host: la casa queda a su nombre y la lee el visitante (catálogo y filtro
--      de provincias).
--   2. Ese mismo INSERT lo rechaza la RLS para un guest, anon y un host que
--      manda el host_id de otro (H-01).
--   3. H-02 y el resto de CHECK con el INSERT de la app: precio, huéspedes,
--      dormitorios, título y provincia en blanco; numeric(10,2) (el redondeo a
--      0 y el desbordamiento), y el valor por defecto de description y de las
--      casillas.
-- =============================================================================

begin;

create schema tests;
grant usage on schema tests to public;

create table tests.ids (name text primary key, id uuid not null unique);
grant select on tests.ids to public;

insert into tests.ids (name, id) values
  ('host1',  '11111111-1111-1111-1111-111111111111'),
  ('host2',  '22222222-2222-2222-2222-222222222222'),
  ('guest1', '33333333-3333-3333-3333-333333333333');

create function tests.id(p_name text) returns uuid
language sql stable as $$
  select id from tests.ids where name = p_name
$$;

-- Ids de las casas creadas durante el test (los genera la base de datos).
create table tests.houses (name text primary key, id uuid not null unique);
grant select, insert on tests.houses to public;

create function tests.house(p_name text) returns uuid
language sql stable as $$
  select id from tests.houses where name = p_name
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

-- -----------------------------------------------------------------------------
-- 1. El INSERT exacto de la app, como host
-- -----------------------------------------------------------------------------
select tests.login('host1');
select tests.lives(
  $$with created as (
      insert into public.houses
        (title, description, province, price_per_night, max_guests, bedrooms,
         pets_allowed, has_pool, has_wifi)
      values ('Casa del Olivo', 'Tranquila', 'Teruel', 85.5, 4, 2, true, false, true)
      returning id
    )
    insert into tests.houses (name, id) select 'olivo', id from created$$,
  'H-01: el host publica con el INSERT de la app y lee el id creado (RETURNING)'
);
select tests.ok(
  (select host_id from public.houses where id = tests.house('olivo')) = tests.id('host1'),
  'H-01: la casa queda a nombre del host sin enviar host_id'
);
select tests.ok(
  (select (title, description, province, price_per_night, max_guests, bedrooms,
           pets_allowed, has_pool, has_wifi)::text
     from public.houses where id = tests.house('olivo'))
    = '("Casa del Olivo",Tranquila,Teruel,85.50,4,2,t,f,t)',
  'la casa guarda todos los campos del formulario (precio con 2 decimales)'
);

-- Descripción vacía y casillas sin marcar: lo que envía la app con el formulario mínimo.
select tests.lives(
  $$with created as (
      insert into public.houses
        (title, description, province, price_per_night, max_guests, bedrooms,
         pets_allowed, has_pool, has_wifi)
      values ('Masía del Río', '', 'Girona', 120, 1, 1, false, false, false)
      returning id
    )
    insert into tests.houses (name, id) select 'masia', id from created$$,
  'el host publica con descripción vacía y sin servicios'
);
select tests.ok(
  (select count(*) from public.houses where host_id = tests.id('host1')) = 2,
  '«Tus casas»: el filtro host_id = user.id devuelve las dos casas del host'
);
select tests.ok(
  (select count(*) from public.houses where host_id = tests.id('host1')
     and id not in (select house_id from public.house_photos)) = 2,
  'una casa recién publicada no tiene fotos (la imagen genérica la cubre la app)'
);

-- Límites aceptados: el precio más alto de numeric(10,2) y el mínimo con céntimos.
select tests.lives(
  $$insert into public.houses (title, description, province, price_per_night, max_guests, bedrooms,
      pets_allowed, has_pool, has_wifi)
    values ('Precio mínimo', '', 'Ceuta', 0.01, 1, 1, false, false, false),
           ('Precio tope de la app', '', 'Melilla', 10000, 50, 30, true, true, true)$$,
  'se aceptan 0,01 €, 10 000 € y los máximos de la app (50 huéspedes, 30 dormitorios)'
);

-- -----------------------------------------------------------------------------
-- 2. El visitante lo ve en el catálogo y en el filtro de provincias
-- -----------------------------------------------------------------------------
select tests.login('anon');
select tests.ok(
  (select title from public.houses where id = tests.house('olivo')) = 'Casa del Olivo',
  'un visitante ve la casa publicada en el catálogo'
);
select tests.ok(
  (select count(*) from public.houses where province = 'Teruel') = 1
    and 'Girona' = any (select distinct province from public.houses),
  'las provincias de las casas publicadas salen en el filtro'
);
select tests.logout();

-- -----------------------------------------------------------------------------
-- 3. H-01 con el INSERT de la app
-- -----------------------------------------------------------------------------
select tests.login('guest1');
select tests.throws(
  $$insert into public.houses (title, description, province, price_per_night, max_guests, bedrooms,
      pets_allowed, has_pool, has_wifi)
    values ('Casa de un guest', '', 'Teruel', 80, 2, 1, false, false, false)$$,
  '42501', 'H-01: un guest no publica con el INSERT de la app'
);
select tests.login('anon');
select tests.throws(
  $$insert into public.houses (title, description, province, price_per_night, max_guests, bedrooms,
      pets_allowed, has_pool, has_wifi)
    values ('Casa anónima', '', 'Teruel', 80, 2, 1, false, false, false)$$,
  '42501', 'H-01: un visitante no publica con el INSERT de la app'
);
select tests.login('host2');
select tests.throws(
  format(
    $$insert into public.houses (host_id, title, description, province, price_per_night, max_guests,
        bedrooms, pets_allowed, has_pool, has_wifi)
      values (%L, 'Casa a nombre de otro', '', 'Teruel', 80, 2, 1, false, false, false)$$,
    tests.id('host1')
  ),
  '42501', 'H-01: un host no publica a nombre de otro aunque mande su host_id'
);
select tests.logout();
select tests.ok(
  (select count(*) from public.houses where title in ('Casa de un guest', 'Casa anónima', 'Casa a nombre de otro')) = 0,
  'H-01: ninguno de los intentos rechazados dejó una casa'
);

-- -----------------------------------------------------------------------------
-- 4. H-02 y demás CHECK con el INSERT de la app
-- -----------------------------------------------------------------------------
select tests.login('host1');
select tests.throws(
  $$insert into public.houses (title, description, province, price_per_night, max_guests, bedrooms,
      pets_allowed, has_pool, has_wifi)
    values ('Precio cero', '', 'Teruel', 0, 2, 1, false, false, false)$$,
  '23514', 'H-02: precio 0 con el INSERT de la app', '%houses_price_per_night_positive%'
);
select tests.throws(
  $$insert into public.houses (title, description, province, price_per_night, max_guests, bedrooms,
      pets_allowed, has_pool, has_wifi)
    values ('Precio negativo', '', 'Teruel', -10, 2, 1, false, false, false)$$,
  '23514', 'H-02: precio negativo con el INSERT de la app', '%houses_price_per_night_positive%'
);
select tests.throws(
  $$insert into public.houses (title, description, province, price_per_night, max_guests, bedrooms,
      pets_allowed, has_pool, has_wifi)
    values ('Precio 0,004', '', 'Teruel', 0.004, 2, 1, false, false, false)$$,
  '23514', 'numeric(10,2) redondea 0,004 a 0,00 y H-02 lo rechaza', '%houses_price_per_night_positive%'
);
select tests.throws(
  $$insert into public.houses (title, description, province, price_per_night, max_guests, bedrooms,
      pets_allowed, has_pool, has_wifi)
    values ('Precio enorme', '', 'Teruel', 100000000, 2, 1, false, false, false)$$,
  '22003', 'numeric(10,2): un precio de 100 millones desborda la columna (la app traduce 22003)'
);
select tests.throws(
  $$insert into public.houses (title, description, province, price_per_night, max_guests, bedrooms,
      pets_allowed, has_pool, has_wifi)
    values ('Cero huéspedes', '', 'Teruel', 80, 0, 1, false, false, false)$$,
  '23514', 'H-02: 0 huéspedes con el INSERT de la app', '%houses_max_guests_min_1%'
);
select tests.throws(
  $$insert into public.houses (title, description, province, price_per_night, max_guests, bedrooms,
      pets_allowed, has_pool, has_wifi)
    values ('Cero dormitorios', '', 'Teruel', 80, 2, 0, false, false, false)$$,
  '23514', 'H-02: 0 dormitorios con el INSERT de la app', '%houses_bedrooms_min_1%'
);
select tests.throws(
  $$insert into public.houses (title, description, province, price_per_night, max_guests, bedrooms,
      pets_allowed, has_pool, has_wifi)
    values ('   ', '', 'Teruel', 80, 2, 1, false, false, false)$$,
  '23514', 'el título en blanco se rechaza', '%houses_title_not_blank%'
);
select tests.throws(
  $$insert into public.houses (title, description, province, price_per_night, max_guests, bedrooms,
      pets_allowed, has_pool, has_wifi)
    values ('Sin provincia', '', '  ', 80, 2, 1, false, false, false)$$,
  '23514', 'la provincia en blanco se rechaza', '%houses_province_not_blank%'
);
select tests.throws(
  $$insert into public.houses (title, description, province, price_per_night, max_guests, bedrooms,
      pets_allowed, has_pool, has_wifi)
    values (null, '', 'Teruel', 80, 2, 1, false, false, false)$$,
  '23502', 'el título es obligatorio (NOT NULL)'
);
select tests.ok(
  (select count(*) from public.houses where host_id = tests.id('host1')) = 4,
  'los INSERT rechazados no dejaron ninguna casa (solo las 4 válidas)'
);

-- El INSERT mínimo (sin description ni casillas) usa los valores por defecto.
select tests.lives(
  $$with created as (
      insert into public.houses (title, province, price_per_night, max_guests, bedrooms)
      values ('Con valores por defecto', 'Navarra', 60, 2, 1)
      returning id
    )
    insert into tests.houses (name, id) select 'defecto', id from created$$,
  'un INSERT sin description ni casillas es válido'
);
select tests.ok(
  (select (description, pets_allowed, has_pool, has_wifi)::text
     from public.houses where id = tests.house('defecto')) = '("",f,f,f)',
  'description vacía y casillas en falso por defecto'
);

select tests.logout();

rollback;
