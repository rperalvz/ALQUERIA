-- =============================================================================
-- Tests del panel del anfitrión (T10). SOLO PARA TESTS LOCALES.
-- -----------------------------------------------------------------------------
-- Se ejecuta con supabase/tests/run.sh después de los stubs y las migraciones.
-- Todo ocurre dentro de una transacción que se deshace al final.
--
-- Cubre lo que hace /anfitrion (src/lib/bookings/queries.ts y host-cancel.ts):
--   1. P-01 ampliada (20261202150000_host_guest_names.sql): el anfitrión lee en
--      profile_names el nombre de los inquilinos de SUS casas (reservas
--      confirmadas y canceladas) y de nadie más; ni guests ni anon ganan nada.
--   2. El anfitrión solo ve las reservas de sus casas (RLS + filtro de la app).
--   3. C-01..C-03: cancela una reserva futura de su casa (cancelled_by = él),
--      no una de una casa ajena (42501) ni una que empieza hoy o pasada (C-02).
--   4. C-04: tras cancelar, las fechas quedan libres.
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
  ('guest2', '44444444-4444-4444-4444-444444444444'),
  ('guest3', '55555555-5555-5555-5555-555555555555'),
  ('guest4', '66666666-6666-6666-6666-666666666666'),
  ('h1',     'a1000000-0000-0000-0000-0000000000f1'),
  ('h2',     'a1000000-0000-0000-0000-0000000000f2'),
  ('h3',     'a1000000-0000-0000-0000-0000000000f3');

create function tests.id(p_name text) returns uuid
language sql stable as $$
  select id from tests.ids where name = p_name
$$;

-- Reservas creadas durante el test (el id lo genera la base de datos, como en la app).
create table tests.bookings (name text primary key, id uuid not null unique);
grant select, insert on tests.bookings to public;

create function tests.booking(p_name text) returns uuid
language sql stable as $$
  select id from tests.bookings where name = p_name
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

-- Nombres que ve en profile_names el usuario de la sesión, entre los dados.
create function tests.visible_names(p_names text[]) returns text[]
language sql stable as $$
  select coalesce(array_agg(i.name order by i.name), '{}')
  from tests.ids i
  join public.profile_names pn on pn.id = i.id
  where i.name = any (p_names)
$$;

-- -----------------------------------------------------------------------------
-- Datos
--   host1: h1 (100 €/noche) y h2 (80 €/noche)      host2: h3 (60 €/noche)
--   guest1 → h1 (futura, la cancelará host1) y h1 (empieza hoy) y h2 (pasada)
--   guest2 → h3 (casa de host2)
--   guest3 → h2, cancelada por el propio guest3 (sigue siendo inquilino de host1)
--   guest4 → sin reservas
-- Ningún guest ha escrito valoraciones: ninguno es visible para anon.
-- -----------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  (tests.id('host1'),  'host1@test.local',  '{"full_name": "Hugo Host",   "role": "host"}'),
  (tests.id('host2'),  'host2@test.local',  '{"full_name": "Helena Host", "role": "host"}'),
  (tests.id('guest1'), 'guest1@test.local', '{"full_name": "Gema Guest",  "role": "guest"}'),
  (tests.id('guest2'), 'guest2@test.local', '{"full_name": "Gil Guest",   "role": "guest"}'),
  (tests.id('guest3'), 'guest3@test.local', '{"full_name": "Greta Guest", "role": "guest"}'),
  (tests.id('guest4'), 'guest4@test.local', '{"full_name": "Gus Guest",   "role": "guest"}');

insert into public.houses (id, host_id, title, province, price_per_night, max_guests, bedrooms) values
  (tests.id('h1'), tests.id('host1'), 'Casa del Olivo', 'Teruel', 100.00, 4, 2),
  (tests.id('h2'), tests.id('host1'), 'Masía del Río',  'Huesca',  80.00, 2, 1),
  (tests.id('h3'), tests.id('host2'), 'Borda Alta',     'Lleida',  60.00, 3, 1);

select tests.login('guest1');
with created as (
  insert into public.bookings (house_id, check_in, check_out, guests) values
    (tests.id('h1'), public.today_madrid() + 10, public.today_madrid() + 13, 2)
  returning id
)
insert into tests.bookings select 'future', id from created;
with created as (
  insert into public.bookings (house_id, check_in, check_out, guests) values
    (tests.id('h1'), public.today_madrid() + 20, public.today_madrid() + 22, 1)
  returning id
)
insert into tests.bookings select 'today', id from created;
with created as (
  insert into public.bookings (house_id, check_in, check_out, guests) values
    (tests.id('h2'), public.today_madrid() + 30, public.today_madrid() + 32, 1)
  returning id
)
insert into tests.bookings select 'past', id from created;

select tests.login('guest2');
with created as (
  insert into public.bookings (house_id, check_in, check_out, guests) values
    (tests.id('h3'), public.today_madrid() + 10, public.today_madrid() + 12, 1)
  returning id
)
insert into tests.bookings select 'other_host', id from created;

select tests.login('guest3');
with created as (
  insert into public.bookings (house_id, check_in, check_out, guests) values
    (tests.id('h2'), public.today_madrid() + 40, public.today_madrid() + 41, 1)
  returning id
)
insert into tests.bookings select 'guest_cancelled', id from created;
select public.cancel_booking(tests.booking('guest_cancelled'));

-- "Pasa el tiempo" (como sistema, sin RLS).
select tests.logout();
update public.bookings
set check_in = public.today_madrid(), check_out = public.today_madrid() + 2
where id = tests.booking('today');
update public.bookings
set check_in = public.today_madrid() - 5, check_out = public.today_madrid() - 2
where id = tests.booking('past');

-- =============================================================================
-- 1. P-01 ampliada: nombres de inquilinos solo para el anfitrión de la casa
-- =============================================================================
select tests.ok(
  (select array_agg(c.column_name::text order by c.ordinal_position)
   from information_schema.columns c
   where c.table_schema = 'public' and c.table_name = 'profile_names')
  = array['id', 'full_name'],
  'P-01: profile_names sigue teniendo solo id y full_name (nunca el rol)'
);
select tests.ok(
  (select p.prosecdef and 'search_path=""' = any (coalesce(p.proconfig, '{}'))
   from pg_proc p
   where p.oid = 'private.visible_profile_names()'::regprocedure)
  and not has_function_privilege('public', 'private.visible_profile_names()', 'execute')
  and not has_schema_privilege('authenticated', 'private', 'usage'),
  'P-01: la función sigue siendo SECURITY DEFINER en private, search_path vacío, sin EXECUTE para PUBLIC'
);

select tests.login('host1');
select tests.ok(
  tests.visible_names(array['guest1', 'guest2', 'guest3', 'guest4'])
  = array['guest1', 'guest3'],
  'P-01: host1 ve a sus inquilinos (confirmada y cancelada) y no a los de casas ajenas ni a otros'
);
select tests.ok(
  (select full_name from public.profile_names where id = tests.id('guest1')) = 'Gema Guest'
  and (select full_name from public.profile_names where id = tests.id('guest3')) = 'Greta Guest',
  'P-01: host1 lee el nombre completo de sus inquilinos (lectura de la app con .in("id", ids))'
);
select tests.ok(
  (select count(*) from public.profile_names
   where id in (tests.id('guest1'), tests.id('guest2'), tests.id('guest3'))) = 2,
  'P-01: la lectura con .in() de la app no devuelve al inquilino de host2'
);
select tests.ok(
  (select count(*) from public.profiles) = 1
  and not exists (select 1 from public.profiles where id = tests.id('guest1')),
  'P-01: host1 sigue sin poder leer profiles de sus inquilinos (ni rol ni datos extra)'
);
select tests.throws(
  $$select role from public.profile_names$$,
  '42703', 'P-01: profile_names no expone el rol tampoco al anfitrión'
);
select tests.throws(
  $$select * from private.visible_profile_names()$$,
  '42501', 'P-01: el anfitrión no llama a la función privada directamente', '%schema private%'
);

select tests.login('host2');
select tests.ok(
  tests.visible_names(array['guest1', 'guest2', 'guest3', 'guest4']) = array['guest2'],
  'P-01: host2 solo ve a su inquilino, no a los de host1'
);

select tests.login('guest1');
select tests.ok(
  tests.visible_names(array['guest2', 'guest3', 'guest4']) = '{}'::text[],
  'P-01: un guest no ve nombres de otros guests'
);
select tests.ok(
  tests.visible_names(array['host1', 'host2']) = array['host1', 'host2'],
  'P-01: un guest sigue viendo el nombre de los anfitriones con casa'
);

select tests.login('guest2');
select tests.ok(
  tests.visible_names(array['guest1', 'guest3', 'guest4']) = '{}'::text[],
  'P-01: reservar en la casa de host2 no da a guest2 visibilidad sobre otros guests'
);

select tests.login('anon');
select tests.ok(
  tests.visible_names(array['guest1', 'guest2', 'guest3', 'guest4']) = '{}'::text[],
  'P-01: anon no ve a ningún inquilino'
);
select tests.ok(
  (select array_agg(id order by id) from public.profile_names)
  = array[tests.id('host1'), tests.id('host2')],
  'P-01: anon sigue viendo solo a los anfitriones con casa'
);

-- =============================================================================
-- 2. El anfitrión solo ve las reservas de sus casas
-- =============================================================================
select tests.login('host1');
select tests.ok(
  (select count(*) from public.bookings) = 4
  and not exists (select 1 from public.bookings where id = tests.booking('other_host')),
  'host1 ve solo las 4 reservas de sus casas (RLS), no la de la casa de host2'
);
-- Lo que hace la app (queries.ts): primero sus casas, luego sus reservas.
select tests.ok(
  (select array_agg(h.id order by h.title) from public.houses h where h.host_id = auth.uid())
  = array[tests.id('h1'), tests.id('h2')],
  'panel: host1 lee sus casas filtrando por host_id'
);
select tests.ok(
  (select count(*)
   from public.bookings b
   join public.houses h on h.id = b.house_id
   where b.house_id in (select id from public.houses where host_id = auth.uid())) = 4,
  'panel: las reservas de sus casas con el embed de la casa'
);
select tests.ok(
  (select count(*) from public.bookings where house_id = tests.id('h3')) = 0,
  'panel: filtrar por una casa ajena (?casa=) no devuelve nada'
);

select tests.login('host2');
select tests.ok(
  (select array_agg(id) from public.bookings) = array[tests.booking('other_host')],
  'host2 ve solo la reserva de su casa'
);

-- =============================================================================
-- 3. C-01..C-03: cancelar como anfitrión
-- =============================================================================
select tests.login('host1');
-- Comprobación previa de la app (host-cancel.ts): la reserva es de una casa suya.
select tests.ok(
  not exists (
    select 1 from public.bookings b
    join public.houses h on h.id = b.house_id
    where b.id = tests.booking('other_host') and h.host_id = auth.uid()
  ),
  'C-01: la comprobación previa de la app no encuentra la reserva de una casa ajena'
);
select tests.throws(
  format('select public.cancel_booking(%L)', tests.booking('other_host')),
  '42501', 'C-01: host1 no cancela una reserva de una casa ajena', '%No tienes permiso%'
);
select tests.throws(
  format('select public.cancel_booking(%L)', tests.booking('today')),
  '55000', 'C-02: el anfitrión no cancela una reserva que empieza hoy', '%posterior a hoy%'
);
select tests.throws(
  format('select public.cancel_booking(%L)', tests.booking('past')),
  '55000', 'C-02: el anfitrión no cancela una reserva pasada', '%posterior a hoy%'
);
select tests.throws(
  format('select public.cancel_booking(%L)', tests.booking('guest_cancelled')),
  '55000', 'C-02: el anfitrión no cancela una reserva ya cancelada', '%ya está cancelada%'
);

select tests.logout();
select tests.ok(
  (select status from public.bookings where id = tests.booking('other_host')) = 'confirmed'
  and (select status from public.bookings where id = tests.booking('today')) = 'confirmed'
  and (select status from public.bookings where id = tests.booking('past')) = 'confirmed',
  'C-01/C-02: los intentos rechazados no cancelan nada'
);

select tests.login('host1');
select tests.ok(
  exists (
    select 1 from public.unavailable_house_ids(public.today_madrid() + 10, public.today_madrid() + 13) u
    where u = tests.id('h1')
  ),
  'C-04 (antes): con la reserva confirmada, h1 está ocupada en esas fechas'
);
select tests.ok(
  (select (public.cancel_booking(tests.booking('future'))).status) = 'cancelled',
  'C-01: el anfitrión cancela una reserva futura de su casa'
);
select tests.ok(
  exists (
    select 1 from public.bookings
    where id = tests.booking('future')
      and status = 'cancelled'
      and cancelled_by = tests.id('host1')
      and cancelled_at is not null
      and guest_id = tests.id('guest1')
      and total_price = 300.00
  ),
  'C-03: no se borra; cancelled_by = anfitrión, con fecha (panel: «Cancelada por ti»)'
);
select tests.ok(
  (select full_name from public.profile_names where id = tests.id('guest1')) = 'Gema Guest',
  'P-01: tras cancelar, host1 sigue viendo el nombre del inquilino de la cancelada'
);

select tests.login('guest1');
select tests.ok(
  exists (
    select 1 from public.bookings
    where id = tests.booking('future')
      and status = 'cancelled'
      and cancelled_by = tests.id('host1')
  ),
  'C-03: el inquilino ve su reserva cancelada por el anfitrión («Cancelada por el anfitrión»)'
);

-- =============================================================================
-- 4. C-04: las fechas quedan libres
-- =============================================================================
select tests.ok(
  not exists (
    select 1 from public.unavailable_house_ids(public.today_madrid() + 10, public.today_madrid() + 13) u
    where u = tests.id('h1')
  ),
  'C-04: tras cancelar el anfitrión, el catálogo ve h1 libre en esas fechas'
);

select tests.login('guest4');
with created as (
  insert into public.bookings (house_id, check_in, check_out, guests) values
    (tests.id('h1'), public.today_madrid() + 10, public.today_madrid() + 13, 2)
  returning id
)
insert into tests.bookings select 'rebooked', id from created;
select tests.ok(
  exists (
    select 1 from public.bookings
    where id = tests.booking('rebooked') and status = 'confirmed' and guest_id = auth.uid()
  ),
  'C-04: otro inquilino reserva exactamente las mismas fechas'
);

select tests.login('host1');
select tests.ok(
  tests.visible_names(array['guest4']) = array['guest4'],
  'P-01: al reservar en su casa, el nuevo inquilino pasa a ser visible para host1'
);
select tests.login('host2');
select tests.ok(
  tests.visible_names(array['guest4']) = '{}'::text[],
  'P-01: pero no para host2'
);

-- =============================================================================
-- 5. C-05: el anfitrión no cancela por UPDATE directo
-- =============================================================================
select tests.login('host1');
select tests.throws(
  format(
    $$update public.bookings set status = 'cancelled', cancelled_by = auth.uid(), cancelled_at = now()
      where id = %L$$,
    tests.booking('rebooked')
  ),
  '42501', 'C-05: el anfitrión no puede cancelar por UPDATE directo'
);

select tests.logout();

rollback;
