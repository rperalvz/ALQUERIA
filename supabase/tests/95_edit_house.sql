-- =============================================================================
-- Tests de editar casa (T15). SOLO PARA TESTS LOCALES.
-- -----------------------------------------------------------------------------
-- Se ejecuta con supabase/tests/run.sh después de los stubs y las migraciones.
-- Todo ocurre dentro de una transacción que se deshace al final.
--
-- /anfitrion/casas/[id]/editar (src/lib/houses/edit.ts) no tiene migración: H-01
-- lo garantiza la política «houses: el host propietario edita sus casas»
-- (using: host_id = auth.uid() y rol host; with check: host_id = auth.uid()).
-- Se prueba con el UPDATE exacto de la app (solo los campos del formulario,
-- filtrado por id, con RETURNING id):
--   1. El host propietario edita su casa y la edición se guarda.
--   2. Otro host y un guest no editan casas ajenas (0 filas, sin error, como
--      ve la app una casa ajena) y anon no tiene privilegio de UPDATE (42501).
--   3. La casa no se puede traspasar (host_id a otro, 42501), ni siquiera por su
--      dueño, y un host tampoco puede apropiarse de la casa de otro.
--   4. H-02 y demás CHECK también en UPDATE (los traduce la app).
--   5. R-03/R-04: cambiar precio y capacidad no toca las reservas existentes y
--      las nuevas usan los valores nuevos.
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

-- Filas que afecta un UPDATE (la RLS no da error con una casa ajena: 0 filas).
create function tests.affected(p_sql text) returns bigint
language plpgsql as $$
declare
  v_count bigint;
begin
  execute 'with u as (' || p_sql || ' returning id) select count(*) from u' into v_count;
  return v_count;
end;
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  (tests.id('host1'),  'host1@test.local',  '{"full_name": "Hugo Host",   "role": "host"}'),
  (tests.id('host2'),  'host2@test.local',  '{"full_name": "Helena Host", "role": "host"}'),
  (tests.id('guest1'), 'guest1@test.local', '{"full_name": "Gema Guest",  "role": "guest"}');

select tests.login('host1');
with created as (
  insert into public.houses
    (title, description, province, price_per_night, max_guests, bedrooms, pets_allowed, has_pool, has_wifi)
  values ('Casa del Olivo', 'Tranquila', 'Teruel', 100, 4, 2, false, false, true)
  returning id
)
insert into tests.houses (name, id) select 'olivo', id from created;
select tests.login('host2');
with created as (
  insert into public.houses
    (title, description, province, price_per_night, max_guests, bedrooms, pets_allowed, has_pool, has_wifi)
  values ('Casa ajena', 'De Helena', 'Girona', 90, 3, 1, false, false, false)
  returning id
)
insert into tests.houses (name, id) select 'ajena', id from created;
select tests.logout();

-- -----------------------------------------------------------------------------
-- 1. El host propietario edita su casa (UPDATE exacto de la app)
-- -----------------------------------------------------------------------------
select tests.login('host1');
select tests.ok(
  tests.affected(format(
    $$update public.houses set
        title = 'Casa del Olivo Reformada', description = 'Con piscina nueva', province = 'Navarra',
        price_per_night = 120.5, max_guests = 6, bedrooms = 3,
        pets_allowed = true, has_pool = true, has_wifi = false
      where id = %L$$,
    tests.house('olivo')
  )) = 1,
  'H-01: el host propietario edita su casa con el UPDATE de la app (1 fila, RETURNING id)'
);
select tests.ok(
  (select (title, description, province, price_per_night, max_guests, bedrooms,
           pets_allowed, has_pool, has_wifi)::text
     from public.houses where id = tests.house('olivo'))
    = '("Casa del Olivo Reformada","Con piscina nueva",Navarra,120.50,6,3,t,t,f)',
  'H-01: la edición guarda todos los campos del formulario'
);
select tests.ok(
  (select host_id from public.houses where id = tests.house('olivo')) = tests.id('host1'),
  'la edición no cambia el propietario'
);
select tests.logout();
select tests.ok(
  (select title from public.houses where id = tests.house('olivo')) = 'Casa del Olivo Reformada',
  'el catálogo (visitante) ve los cambios'
);

-- -----------------------------------------------------------------------------
-- 2. Otro host, un guest y anon no editan casas ajenas
-- -----------------------------------------------------------------------------
select tests.login('host2');
select tests.ok(
  tests.affected(format(
    $$update public.houses set title = 'Robada', price_per_night = 1 where id = %L$$,
    tests.house('olivo')
  )) = 0,
  'H-01: otro host no edita la casa (0 filas, la app lo muestra como «no encontrada»)'
);
select tests.login('guest1');
select tests.ok(
  tests.affected(format(
    $$update public.houses set title = 'Robada', price_per_night = 1 where id = %L$$,
    tests.house('olivo')
  )) = 0,
  'H-01: un guest no edita la casa (0 filas)'
);
select tests.ok(
  tests.affected(format(
    $$update public.houses set title = 'Robada' where id = %L$$, tests.house('ajena')
  )) = 0,
  'H-01: un guest tampoco edita otra casa'
);
select tests.login('anon');
select tests.throws(
  format($$update public.houses set title = 'Robada' where id = %L$$, tests.house('olivo')),
  '42501', 'H-01: anon no tiene privilegio de UPDATE (42501, la app lo traduce a «sin permiso»)'
);
select tests.logout();
select tests.ok(
  (select (title, price_per_night, max_guests)::text from public.houses where id = tests.house('olivo'))
    = '("Casa del Olivo Reformada",120.50,6)',
  'H-01: ningún intento ajeno cambió la casa'
);

-- -----------------------------------------------------------------------------
-- 3. La casa no se traspasa ni se roba
-- -----------------------------------------------------------------------------
select tests.login('host1');
select tests.throws(
  format($$update public.houses set host_id = %L where id = %L$$,
    tests.id('host2'), tests.house('olivo')),
  '42501', 'H-01: ni su dueño puede traspasar la casa a otro host (with check)'
);
select tests.throws(
  format($$update public.houses set host_id = %L where id = %L$$,
    tests.id('guest1'), tests.house('olivo')),
  '42501', 'H-01: ni su dueño puede traspasar la casa a un guest'
);
select tests.throws(
  format($$update public.houses set title = 'Con traspaso', host_id = %L where id = %L$$,
    tests.id('host2'), tests.house('olivo')),
  '42501', 'H-01: el traspaso falla aunque vaya junto a campos editables'
);
select tests.ok(
  tests.affected(format(
    $$update public.houses set host_id = %L where id = %L$$, tests.id('host1'), tests.house('ajena')
  )) = 0,
  'H-01: un host no se apropia de la casa de otro (0 filas)'
);
select tests.logout();
select tests.ok(
  (select host_id from public.houses where id = tests.house('olivo')) = tests.id('host1')
    and (select host_id from public.houses where id = tests.house('ajena')) = tests.id('host2')
    and (select title from public.houses where id = tests.house('olivo')) = 'Casa del Olivo Reformada',
  'H-01: tras los intentos, cada casa sigue siendo de su host y sin cambios'
);

-- -----------------------------------------------------------------------------
-- 4. H-02 y demás CHECK en UPDATE
-- -----------------------------------------------------------------------------
select tests.login('host1');
select tests.throws(
  format($$update public.houses set price_per_night = 0 where id = %L$$, tests.house('olivo')),
  '23514', 'H-02: precio 0 en un UPDATE', '%houses_price_per_night_positive%'
);
select tests.throws(
  format($$update public.houses set price_per_night = 0.004 where id = %L$$, tests.house('olivo')),
  '23514', 'numeric(10,2) redondea 0,004 a 0,00 y H-02 lo rechaza en un UPDATE',
  '%houses_price_per_night_positive%'
);
select tests.throws(
  format($$update public.houses set price_per_night = 100000000 where id = %L$$, tests.house('olivo')),
  '22003', 'numeric(10,2): un precio de 100 millones desborda la columna en un UPDATE'
);
select tests.throws(
  format($$update public.houses set max_guests = 0 where id = %L$$, tests.house('olivo')),
  '23514', 'H-02: 0 huéspedes en un UPDATE', '%houses_max_guests_min_1%'
);
select tests.throws(
  format($$update public.houses set bedrooms = 0 where id = %L$$, tests.house('olivo')),
  '23514', 'H-02: 0 dormitorios en un UPDATE', '%houses_bedrooms_min_1%'
);
select tests.throws(
  format($$update public.houses set title = '   ' where id = %L$$, tests.house('olivo')),
  '23514', 'el título en blanco se rechaza en un UPDATE', '%houses_title_not_blank%'
);
select tests.throws(
  format($$update public.houses set province = '  ' where id = %L$$, tests.house('olivo')),
  '23514', 'la provincia en blanco se rechaza en un UPDATE', '%houses_province_not_blank%'
);
select tests.logout();

-- -----------------------------------------------------------------------------
-- 5. R-03 / R-04: las reservas existentes no cambian, las nuevas usan lo nuevo
-- -----------------------------------------------------------------------------
create table tests.bookings (name text primary key, id uuid not null unique);
grant select, insert on tests.bookings to public;

select tests.login('guest1');
with created as (
  insert into public.bookings (house_id, check_in, check_out, guests)
  values (tests.house('olivo'), public.today_madrid() + 10, public.today_madrid() + 12, 6)
  returning id
)
insert into tests.bookings (name, id) select 'antes', id from created;
select tests.ok(
  (select total_price from public.bookings where id = (select id from tests.bookings where name = 'antes')) = 241.00,
  'R-04: la reserva previa se calculó con el precio de entonces (2 noches x 120,50)'
);
select tests.login('host1');
select tests.lives(
  format($$update public.houses set price_per_night = 200, max_guests = 2 where id = %L$$, tests.house('olivo')),
  'el host sube el precio y baja la capacidad con reservas ya hechas'
);
select tests.login('guest1');
select tests.ok(
  (select (total_price, guests, status)::text from public.bookings
     where id = (select id from tests.bookings where name = 'antes')) = '(241.00,6,confirmed)',
  'R-04: editar la casa no cambia precio total, huéspedes ni estado de las reservas existentes'
);
select tests.throws(
  format($$insert into public.bookings (house_id, check_in, check_out, guests)
    values (%L, public.today_madrid() + 20, public.today_madrid() + 22, 3)$$, tests.house('olivo')),
  '23514', 'R-03: una reserva nueva respeta la capacidad nueva'
);
with created as (
  insert into public.bookings (house_id, check_in, check_out, guests)
  values (tests.house('olivo'), public.today_madrid() + 30, public.today_madrid() + 32, 2)
  returning id
)
insert into tests.bookings (name, id) select 'despues', id from created;
select tests.ok(
  (select total_price from public.bookings where id = (select id from tests.bookings where name = 'despues')) = 400.00,
  'R-04: una reserva nueva usa el precio nuevo (2 noches x 200)'
);
select tests.logout();

rollback;
