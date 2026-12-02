-- =============================================================================
-- Tests del flujo de cancelación del inquilino (T09). SOLO PARA TESTS LOCALES.
-- -----------------------------------------------------------------------------
-- Se ejecuta con supabase/tests/run.sh después de los stubs y las migraciones.
-- Todo ocurre dentro de una transacción que se deshace al final.
--
-- 10_rls_and_rules.sql ya cubre cancel_booking (C-01..C-05) con reservas
-- sueltas. Aquí se prueba exactamente lo que hace «Mis reservas»
-- (src/lib/bookings/queries.ts y cancel.ts) de punta a punta:
--   1. leer las reservas del guest (guest_id = auth.uid()) con su casa;
--   2. comprobación previa (id, status, check_in) filtrando por guest_id;
--   3. rpc cancel_booking(booking_id) como el guest;
--   4. C-04: el mismo guest vuelve a reservar exactamente las mismas fechas, y
--      el catálogo (unavailable_house_ids) las ve libres tras cancelar.
-- Más los límites de C-02 (entra mañana sí; entra hoy, en curso o pasada no).
-- =============================================================================

begin;

create schema tests;
grant usage on schema tests to public;

create table tests.ids (name text primary key, id uuid not null unique);
grant select on tests.ids to public;

insert into tests.ids (name, id) values
  ('host1',  '11111111-1111-1111-1111-111111111111'),
  ('guest1', '33333333-3333-3333-3333-333333333333'),
  ('guest2', '44444444-4444-4444-4444-444444444444'),
  ('h1',     'a1000000-0000-0000-0000-0000000000e1'),
  ('h2',     'a1000000-0000-0000-0000-0000000000e2');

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

-- -----------------------------------------------------------------------------
-- Datos
--   h1: 100 €/noche, máx. 4 huéspedes    h2: 80 €/noche, máx. 2 huéspedes
-- -----------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  (tests.id('host1'),  'host1@test.local',  '{"full_name": "Hugo Host",  "role": "host"}'),
  (tests.id('guest1'), 'guest1@test.local', '{"full_name": "Gema Guest", "role": "guest"}'),
  (tests.id('guest2'), 'guest2@test.local', '{"full_name": "Gil Guest",  "role": "guest"}');

insert into public.houses (id, host_id, title, province, price_per_night, max_guests, bedrooms) values
  (tests.id('h1'), tests.id('host1'), 'Casa del Olivo', 'Teruel', 100.00, 4, 2),
  (tests.id('h2'), tests.id('host1'), 'Masía del Río',  'Huesca',  80.00, 2, 1);

-- Reservas de guest1 (como hace la app: sin total_price, guest_id ni status).
--   future:    h1, +10..+13   (se cancelará y se volverá a reservar)
--   tomorrow:  h2, +1..+3     (límite de C-02: entra mañana → sí)
--   today:     h1, +5..+7     (luego "pasa el tiempo": entra hoy → no)
--   past:      h2, +20..+22   (luego "pasa el tiempo": ya terminada → no)
--   other:     h1, +30..+32   de guest2 (C-01)
select tests.login('guest1');
with created as (
  insert into public.bookings (house_id, check_in, check_out, guests) values
    (tests.id('h1'), public.today_madrid() + 10, public.today_madrid() + 13, 2)
  returning id
)
insert into tests.bookings select 'future', id from created;
with created as (
  insert into public.bookings (house_id, check_in, check_out, guests) values
    (tests.id('h2'), public.today_madrid() + 1, public.today_madrid() + 3, 1)
  returning id
)
insert into tests.bookings select 'tomorrow', id from created;
with created as (
  insert into public.bookings (house_id, check_in, check_out, guests) values
    (tests.id('h1'), public.today_madrid() + 5, public.today_madrid() + 7, 1)
  returning id
)
insert into tests.bookings select 'today', id from created;
with created as (
  insert into public.bookings (house_id, check_in, check_out, guests) values
    (tests.id('h2'), public.today_madrid() + 20, public.today_madrid() + 22, 1)
  returning id
)
insert into tests.bookings select 'past', id from created;

select tests.login('guest2');
with created as (
  insert into public.bookings (house_id, check_in, check_out, guests) values
    (tests.id('h1'), public.today_madrid() + 30, public.today_madrid() + 32, 1)
  returning id
)
insert into tests.bookings select 'other', id from created;

-- "Pasa el tiempo" (como sistema, sin RLS).
select tests.logout();
update public.bookings
set check_in = public.today_madrid(), check_out = public.today_madrid() + 2
where id = tests.booking('today');
update public.bookings
set check_in = public.today_madrid() - 5, check_out = public.today_madrid() - 2
where id = tests.booking('past');

-- =============================================================================
-- 1. Lectura de «Mis reservas» (queries.ts)
-- =============================================================================
select tests.login('guest1');
select tests.ok(
  (select count(*) from public.bookings where guest_id = auth.uid()) = 4,
  'Mis reservas: el guest ve sus 4 reservas'
);
select tests.ok(
  not exists (select 1 from public.bookings where id = tests.booking('other')),
  'Mis reservas: el guest no ve reservas ajenas (RLS)'
);
select tests.ok(
  (select count(*)
   from public.bookings b
   join public.houses h on h.id = b.house_id
   where b.guest_id = auth.uid()) = 4,
  'Mis reservas: el embed bookings → houses funciona con la sesión del guest'
);

-- =============================================================================
-- 2. C-01: solo el inquilino de la reserva (desde «Mis reservas»)
-- =============================================================================
select tests.ok(
  not exists (
    select 1 from public.bookings
    where id = tests.booking('other') and guest_id = auth.uid()
  ),
  'C-01: la comprobación previa de la app no encuentra la reserva ajena'
);
select tests.throws(
  format('select public.cancel_booking(%L)', tests.booking('other')),
  '42501', 'C-01: el guest no cancela una reserva ajena llamando al RPC', '%No tienes permiso%'
);

select tests.login('anon');
select tests.throws(
  format('select public.cancel_booking(%L)', tests.booking('future')),
  '42501', 'C-01: un visitante no puede ejecutar cancel_booking', '%permission denied%'
);

select tests.logout();
select tests.ok(
  (select count(*) from public.bookings where status = 'cancelled') = 0,
  'C-01: los intentos rechazados no cancelan nada'
);

-- =============================================================================
-- 3. C-02: límites de fecha
-- =============================================================================
select tests.login('guest1');
select tests.throws(
  format('select public.cancel_booking(%L)', tests.booking('today')),
  '55000', 'C-02: una reserva que entra hoy (en curso) no se cancela', '%posterior a hoy%'
);
select tests.throws(
  format('select public.cancel_booking(%L)', tests.booking('past')),
  '55000', 'C-02: una reserva pasada no se cancela', '%posterior a hoy%'
);
select tests.lives(
  format('select public.cancel_booking(%L)', tests.booking('tomorrow')),
  'C-02: una reserva que entra mañana sí se cancela'
);
select tests.throws(
  format('select public.cancel_booking(%L)', tests.booking('tomorrow')),
  '55000', 'C-02: una reserva ya cancelada no se vuelve a cancelar', '%ya está cancelada%'
);

-- =============================================================================
-- 4. C-03 y C-04 de punta a punta: reservar → cancelar → volver a reservar
-- =============================================================================
select tests.ok(
  exists (
    select 1 from public.unavailable_house_ids(public.today_madrid() + 10, public.today_madrid() + 13) u
    where u = tests.id('h1')
  ),
  'C-04 (antes): con la reserva confirmada, el catálogo ve h1 ocupada en esas fechas'
);
select tests.throws(
  $$insert into public.bookings (house_id, check_in, check_out, guests)
    values (tests.id('h1'), public.today_madrid() + 10, public.today_madrid() + 13, 2)$$,
  '23P01', 'C-04 (antes): las mismas fechas no se pueden volver a reservar', '%bookings_no_overlap%'
);

-- Lo que hace la Server Action: rpc("cancel_booking", { booking_id }).
select tests.ok(
  (select (public.cancel_booking(tests.booking('future'))).status) = 'cancelled',
  'C-03: cancel_booking devuelve la reserva cancelada'
);
select tests.ok(
  exists (
    select 1 from public.bookings
    where id = tests.booking('future')
      and guest_id = auth.uid()
      and status = 'cancelled'
      and cancelled_by = auth.uid()
      and cancelled_at is not null
      and check_in = public.today_madrid() + 10
      and check_out = public.today_madrid() + 13
      and total_price = 300.00
  ),
  'C-03: no se borra; el guest la sigue viendo, «Cancelada por ti» y con fecha'
);
select tests.ok(
  (select count(*) from public.bookings where guest_id = auth.uid()) = 4,
  'C-03: «Mis reservas» sigue mostrando las 4 reservas (2 canceladas)'
);
select tests.ok(
  not exists (
    select 1 from public.unavailable_house_ids(public.today_madrid() + 10, public.today_madrid() + 13) u
    where u = tests.id('h1')
  ),
  'C-04: tras cancelar, el catálogo ve h1 libre en esas fechas'
);

with created as (
  insert into public.bookings (house_id, check_in, check_out, guests) values
    (tests.id('h1'), public.today_madrid() + 10, public.today_madrid() + 13, 2)
  returning id
)
insert into tests.bookings select 'rebooked', id from created;
select tests.ok(
  exists (
    select 1 from public.bookings
    where id = tests.booking('rebooked')
      and status = 'confirmed'
      and guest_id = auth.uid()
      and total_price = 300.00
  ),
  'C-04: el mismo guest vuelve a reservar exactamente las mismas fechas'
);
select tests.ok(
  tests.booking('rebooked') <> tests.booking('future'),
  'C-04: es una reserva nueva; la cancelada se conserva (C-03)'
);

select tests.login('guest2');
select tests.throws(
  $$insert into public.bookings (house_id, check_in, check_out, guests)
    values (tests.id('h1'), public.today_madrid() + 11, public.today_madrid() + 12, 1)$$,
  '23P01', 'R-01: la nueva reserva confirmada vuelve a bloquear esas fechas', '%bookings_no_overlap%'
);

-- =============================================================================
-- 5. C-05: la cancelación no se deshace ni se hace por UPDATE directo
-- =============================================================================
select tests.login('guest1');
select tests.throws(
  format(
    $$update public.bookings set status = 'confirmed', cancelled_by = null, cancelled_at = null
      where id = %L$$,
    tests.booking('future')
  ),
  '42501', 'C-05: el guest no puede reactivar por UPDATE una reserva cancelada'
);
select tests.throws(
  format(
    $$update public.bookings set status = 'cancelled', cancelled_by = auth.uid(), cancelled_at = now()
      where id = %L$$,
    tests.booking('rebooked')
  ),
  '42501', 'C-05: el guest no puede cancelar por UPDATE directo'
);
select tests.throws(
  format('delete from public.bookings where id = %L', tests.booking('rebooked')),
  '42501', 'C-05: el guest no puede borrar su reserva'
);

select tests.logout();
select tests.ok(
  (select status from public.bookings where id = tests.booking('future')) = 'cancelled'
  and (select status from public.bookings where id = tests.booking('rebooked')) = 'confirmed',
  'C-05: los estados siguen intactos tras los intentos'
);

rollback;
