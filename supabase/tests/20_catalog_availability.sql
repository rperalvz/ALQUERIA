-- =============================================================================
-- Tests de la disponibilidad del catálogo (T06). SOLO PARA TESTS LOCALES.
-- -----------------------------------------------------------------------------
-- Se ejecuta con supabase/tests/run.sh después de los stubs y las migraciones.
-- Todo ocurre dentro de una transacción que se deshace al final.
-- Cubre public.unavailable_house_ids(check_in, check_out) y la función privada
-- SECURITY DEFINER que hay detrás: criterio de solape de R-01 ('[)' y solo
-- reservas confirmed) y que un visitante sigue sin poder leer bookings.
-- =============================================================================

begin;

create schema tests;
grant usage on schema tests to public;

create table tests.ids (name text primary key, id uuid not null unique);
grant select on tests.ids to public;

insert into tests.ids (name, id) values
  ('host1',   '11111111-1111-1111-1111-111111111111'),
  ('guest1',  '33333333-3333-3333-3333-333333333333'),
  ('hA',      'a1000000-0000-0000-0000-00000000000a'),
  ('hB',      'a1000000-0000-0000-0000-00000000000b'),
  ('hC',      'a1000000-0000-0000-0000-00000000000c'),
  ('hD',      'a1000000-0000-0000-0000-00000000000d');

create function tests.id(p_name text) returns uuid
language sql stable as $$
  select id from tests.ids where name = p_name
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

-- Ids de casas no disponibles entre today+a y today+b, ordenados y como texto
-- legible (nombres de tests.ids) para comparar fácilmente.
create function tests.unavailable(p_from int, p_to int) returns text[]
language sql stable as $$
  select coalesce(array_agg(i.name order by i.name), '{}')
  from public.unavailable_house_ids(
         public.today_madrid() + p_from, public.today_madrid() + p_to) u(id)
  join tests.ids i on i.id = u.id
$$;
grant execute on function tests.unavailable(int, int) to public;

-- -----------------------------------------------------------------------------
-- Datos
--   hA: confirmada [+10, +15)
--   hB: solo una reserva CANCELADA [+10, +15)
--   hC: sin reservas
--   hD: confirmadas [+10, +15) y [+15, +18) (consecutivas)
-- -----------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  (tests.id('host1'),  'host1@test.local',  '{"full_name": "Hugo Host",  "role": "host"}'),
  (tests.id('guest1'), 'guest1@test.local', '{"full_name": "Gema Guest", "role": "guest"}');

insert into public.houses (id, host_id, title, province, price_per_night, max_guests, bedrooms) values
  (tests.id('hA'), tests.id('host1'), 'A', 'Teruel', 100, 4, 2),
  (tests.id('hB'), tests.id('host1'), 'B', 'Teruel', 100, 4, 2),
  (tests.id('hC'), tests.id('host1'), 'C', 'Teruel', 100, 4, 2),
  (tests.id('hD'), tests.id('host1'), 'D', 'Teruel', 100, 4, 2);

insert into public.bookings (house_id, guest_id, check_in, check_out, guests) values
  (tests.id('hA'), tests.id('guest1'), public.today_madrid() + 10, public.today_madrid() + 15, 2),
  (tests.id('hD'), tests.id('guest1'), public.today_madrid() + 10, public.today_madrid() + 15, 2),
  (tests.id('hD'), tests.id('guest1'), public.today_madrid() + 15, public.today_madrid() + 18, 2);

insert into public.bookings
  (house_id, guest_id, check_in, check_out, guests, status, cancelled_by, cancelled_at)
values
  (tests.id('hB'), tests.id('guest1'), public.today_madrid() + 10, public.today_madrid() + 15,
   2, 'cancelled', tests.id('guest1'), now());

-- =============================================================================
-- Criterio de solape (el mismo que R-01 / C-04), como visitante
-- =============================================================================
select tests.login('anon');

select tests.ok(tests.unavailable(1, 5) = '{}',
  'disponibilidad: rango sin solape con ninguna reserva -> todas disponibles');
select tests.ok(tests.unavailable(20, 25) = '{}',
  'disponibilidad: rango posterior a las reservas -> todas disponibles');
select tests.ok(tests.unavailable(5, 12) = array['hA', 'hD'],
  'disponibilidad: solape parcial por el principio de la reserva');
select tests.ok(tests.unavailable(13, 20) = array['hA', 'hD'],
  'disponibilidad: solape parcial por el final de la reserva');
select tests.ok(tests.unavailable(11, 13) = array['hA', 'hD'],
  'disponibilidad: rango contenido dentro de una reserva');
select tests.ok(tests.unavailable(5, 20) = array['hA', 'hD'],
  'disponibilidad: rango que contiene la reserva entera (y una casa se devuelve una sola vez)');
select tests.ok(tests.unavailable(10, 15) = array['hA', 'hD'],
  'disponibilidad: mismas fechas que la reserva');
select tests.ok(tests.unavailable(14, 15) = array['hA', 'hD'],
  'disponibilidad: una sola noche, la última de la reserva');
select tests.ok(tests.unavailable(5, 10) = '{}',
  'disponibilidad: check_out nuevo == check_in de otra reserva -> disponible');
select tests.ok(
  not ('hA' = any (tests.unavailable(15, 17)))
  and 'hD' = any (tests.unavailable(15, 17)),
  'disponibilidad: check_in nuevo == check_out de otra reserva -> disponible (hA); hD sigue ocupada por la contigua');
select tests.ok(tests.unavailable(18, 20) = '{}',
  'disponibilidad: reservas consecutivas, el check_out de la última queda libre');
select tests.ok(
  not ('hB' = any (tests.unavailable(10, 15)))
  and not ('hB' = any (tests.unavailable(1, 40))),
  'disponibilidad: una reserva cancelada no bloquea las fechas (C-04)');
select tests.ok(
  not ('hC' = any (tests.unavailable(1, 40))),
  'disponibilidad: una casa sin reservas siempre está disponible');

-- Rangos inválidos: no bloquean nada (la app los valida antes con zod)
select tests.ok(
  (select count(*) from public.unavailable_house_ids(null, null)) = 0
  and (select count(*) from public.unavailable_house_ids(public.today_madrid() + 10, null)) = 0
  and (select count(*) from public.unavailable_house_ids(null, public.today_madrid() + 15)) = 0,
  'disponibilidad: fechas nulas no devuelven casas ni dan error');
select tests.ok(
  (select count(*) from public.unavailable_house_ids(
     public.today_madrid() + 12, public.today_madrid() + 12)) = 0
  and (select count(*) from public.unavailable_house_ids(
     public.today_madrid() + 15, public.today_madrid() + 10)) = 0,
  'disponibilidad: check_out <= check_in no devuelve casas ni dan error');

-- =============================================================================
-- Un visitante no ve datos de reservas ni puede llamar a lo privado
-- =============================================================================
select tests.throws(
  $$select count(*) from public.bookings$$,
  '42501', 'privacidad: anon sigue sin poder leer bookings'
);
select tests.throws(
  $$select * from private.unavailable_house_ids(
      public.today_madrid() + 10, public.today_madrid() + 15)$$,
  '42501', 'privacidad: anon no puede llamar a private.unavailable_house_ids', '%schema private%'
);
select tests.throws(
  $$select * from private.visible_profile_names()$$,
  '42501', 'privacidad: anon no accede a nada del esquema private', '%schema private%'
);

-- Un usuario autenticado sin relación con las reservas tampoco las ve, pero sí
-- puede consultar la disponibilidad
select tests.logout();
insert into auth.users (id, email, raw_user_meta_data)
  values ('77777777-7777-7777-7777-777777777777', 'guest9@test.local',
          '{"full_name": "Gina Guest", "role": "guest"}');
insert into tests.ids (name, id) values ('guest9', '77777777-7777-7777-7777-777777777777');
select tests.login('guest9');
select tests.ok(
  (select count(*) from public.bookings) = 0
  and tests.unavailable(11, 13) = array['hA', 'hD'],
  'privacidad: un guest ajeno no lee bookings pero sí consulta la disponibilidad');
select tests.throws(
  $$select * from private.unavailable_house_ids(
      public.today_madrid() + 10, public.today_madrid() + 15)$$,
  '42501', 'privacidad: authenticated no puede llamar a private.unavailable_house_ids',
  '%schema private%'
);

-- =============================================================================
-- Estructura y privilegios mínimos
-- =============================================================================
select tests.logout();

select tests.ok(
  (select p.prorettype = 'uuid'::regtype and p.proretset
   from pg_proc p
   where p.oid = 'public.unavailable_house_ids(date, date)'::regprocedure)
  and (select p.prorettype = 'uuid'::regtype and p.proretset
       from pg_proc p
       where p.oid = 'private.unavailable_house_ids(date, date)'::regprocedure),
  'estructura: ambas funciones devuelven solo un conjunto de uuid (ids de casas)'
);
select tests.ok(
  (select p.prosecdef and 'search_path=""' = any (coalesce(p.proconfig, '{}'))
   from pg_proc p
   where p.oid = 'private.unavailable_house_ids(date, date)'::regprocedure),
  'estructura: la función privada es SECURITY DEFINER con search_path vacío'
);
select tests.ok(
  (select not p.prosecdef and 'search_path=""' = any (coalesce(p.proconfig, '{}'))
   from pg_proc p
   where p.oid = 'public.unavailable_house_ids(date, date)'::regprocedure),
  'estructura: el wrapper público es SECURITY INVOKER con search_path vacío'
);
select tests.ok(
  has_function_privilege('anon', 'public.unavailable_house_ids(date, date)', 'execute')
  and has_function_privilege('authenticated', 'public.unavailable_house_ids(date, date)', 'execute')
  and not has_function_privilege('service_role', 'public.unavailable_house_ids(date, date)', 'execute')
  and not has_function_privilege('service_role', 'private.unavailable_house_ids(date, date)', 'execute'),
  'privilegios: execute solo para anon y authenticated (no service_role)'
);
select tests.ok(
  not has_schema_privilege('anon', 'private', 'usage')
  and not has_schema_privilege('authenticated', 'private', 'usage'),
  'privilegios: anon y authenticated siguen sin USAGE sobre el esquema private'
);
select tests.ok(
  not exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
    where n.nspname in ('public', 'private')
      and p.proname = 'unavailable_house_ids'
      and a.grantee = 0 -- PUBLIC
  ),
  'privilegios: PUBLIC no tiene execute sobre las funciones de disponibilidad'
);

rollback;
