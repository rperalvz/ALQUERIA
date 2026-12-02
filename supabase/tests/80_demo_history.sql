-- =============================================================================
-- Tests del script de datos de demostración (T12). SOLO PARA TESTS LOCALES.
-- -----------------------------------------------------------------------------
-- Ejecuta supabase/seed/demo-history.sql (copiado por run.sh a /tmp) con \i,
-- igual que lo pegará el usuario en el SQL Editor (rol postgres):
--   1. sin los usuarios de prueba → falla con un mensaje claro y no deja nada;
--   2. primera ejecución → recuentos esperados y reglas respetadas;
--   3. segunda ejecución → no duplica nada (idempotente);
--   4. el trigger de R-02 queda activo y R-01 sigue intacto;
--   5. si choca con una reserva confirmada real → falla y no inserta nada.
--
-- El script hace su propio begin/commit, así que este archivo NO va dentro de
-- una transacción: los datos se borran a mano al final (es el último test).
-- =============================================================================

create schema tests;
grant usage on schema tests to public;

create table tests.ids (name text primary key, id uuid not null unique);
grant select on tests.ids to public;

insert into tests.ids (name, id) values
  ('host',   '5a000000-0000-4000-8000-000000000001'),
  ('guest',  '5a000000-0000-4000-8000-000000000002'),
  ('other',  '5a000000-0000-4000-8000-000000000003'),
  ('h1',     '5a000000-0000-4000-8000-0000000000a1'),
  ('h2',     '5a000000-0000-4000-8000-0000000000a2'),
  ('h3',     '5a000000-0000-4000-8000-0000000000a3'),
  ('h4',     '5a000000-0000-4000-8000-0000000000a4');

create function tests.id(p_name text) returns uuid
language sql stable as $$
  select id from tests.ids where name = p_name
$$;

create function tests.login(p_name text) returns void
language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', tests.id(p_name)::text, true);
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

-- Reservas del script (UUIDs fijos con este prefijo).
create function tests.is_demo(p_id uuid) returns boolean
language sql immutable as $$
  select p_id::text like 'd0000000-de00-4000-8000-%'
$$;

-- ¿Está activo el trigger de R-02?
create function tests.r02_trigger_enabled() returns boolean
language sql stable as $$
  select exists (
    select 1 from pg_catalog.pg_trigger t
    where t.tgrelid = 'public.bookings'::regclass
      and t.tgname = 'bookings_10_check_in_not_past'
      and t.tgenabled = 'O'
  )
$$;

-- =============================================================================
-- 1. Sin los usuarios de prueba: falla con un mensaje claro y no deja nada
-- =============================================================================
\set ON_ERROR_STOP off
\i /tmp/demo-history.sql
\set ON_ERROR_STOP on

select tests.ok(
  :'LAST_ERROR_MESSAGE' like '%no existe el usuario inquilino@alqueria.test%',
  'demo: sin usuarios de prueba falla con un mensaje claro'
);
select tests.ok(
  not exists (select 1 from public.bookings) and not exists (select 1 from public.reviews),
  'demo: el fallo no deja reservas ni valoraciones'
);
select tests.ok(tests.r02_trigger_enabled(), 'demo: tras el fallo el trigger de R-02 sigue activo');

-- =============================================================================
-- Datos: los usuarios de prueba del seed y casas del anfitrión
--   h1: máx. 1 huésped (el script debe respetar R-03) · h4 se crea la última
--   other: otro inquilino con una reserva real que no choca con el script
-- =============================================================================
insert into auth.users (id, email, raw_user_meta_data) values
  (tests.id('host'),  'anfitrion@alqueria.test', '{"full_name": "Ana Anfitriona", "role": "host"}'),
  (tests.id('guest'), 'inquilino@alqueria.test', '{"full_name": "Íñigo Inquilino", "role": "guest"}'),
  (tests.id('other'), 'otra@test.local',         '{"full_name": "Olga Otra", "role": "guest"}');

insert into public.houses (id, host_id, title, province, price_per_night, max_guests, bedrooms, created_at) values
  (tests.id('h1'), tests.id('host'), 'Casita mínima',  'Teruel',  55.50, 1, 1, now() - interval '30 days'),
  (tests.id('h2'), tests.id('host'), 'Casa del Olivo', 'Huesca', 100.00, 4, 2, now() - interval '29 days'),
  (tests.id('h3'), tests.id('host'), 'Masía del Río',  'Girona',  80.00, 6, 3, now() - interval '28 days'),
  (tests.id('h4'), tests.id('host'), 'Casa nueva',     'Lleida',  90.00, 4, 2, now());

insert into public.bookings (id, house_id, guest_id, check_in, check_out, guests) values
  ('5a000000-0000-4000-8000-0000000000b1', tests.id('h1'), tests.id('other'),
   public.today_madrid() + 10, public.today_madrid() + 12, 1);

-- =============================================================================
-- 2. Primera ejecución
-- =============================================================================
\i /tmp/demo-history.sql

select tests.ok(tests.r02_trigger_enabled(), 'demo (1.ª): el trigger de R-02 queda activo');

select tests.ok(
  (select count(*) from public.bookings where tests.is_demo(id)) = 12
  and (select count(*) from public.bookings where tests.is_demo(id) and guest_id = tests.id('guest')) = 12,
  'demo (1.ª): 12 reservas, todas del inquilino de prueba'
);
select tests.ok(
  (select count(*) from public.bookings b join public.houses h on h.id = b.house_id
   where tests.is_demo(b.id) and h.host_id = tests.id('host')
     and h.id in (tests.id('h1'), tests.id('h2'), tests.id('h3'))) = 12,
  'demo (1.ª): todas en las 3 primeras casas del anfitrión de prueba'
);
select tests.ok(
  (select count(*) from public.bookings
   where tests.is_demo(id) and status = 'confirmed' and check_out <= public.today_madrid()) = 6,
  'demo (1.ª): 6 pasadas confirmadas'
);
select tests.ok(
  (select count(*) from public.bookings
   where tests.is_demo(id) and status = 'confirmed' and check_in > public.today_madrid() + 90) = 2,
  'demo (1.ª): 2 futuras confirmadas, lejos de hoy'
);
select tests.ok(
  (select count(*) from public.bookings
   where tests.is_demo(id) and status = 'cancelled' and cancelled_by = tests.id('guest')) = 2
  and (select count(*) from public.bookings
       where tests.is_demo(id) and status = 'cancelled' and cancelled_by = tests.id('host')) = 2,
  'demo (1.ª): 4 canceladas, 2 por el inquilino y 2 por el anfitrión'
);
select tests.ok(
  not exists (
    select 1 from public.bookings
    where tests.is_demo(id) and status = 'cancelled'
      and not (
        cancelled_at > created_at
        and (cancelled_at at time zone 'Europe/Madrid')::date < check_in
        and check_out <= public.today_madrid()
      )
  ),
  'demo (1.ª): las canceladas son pasadas y se cancelaron después de crearse y antes de la entrada'
);
select tests.ok(
  not exists (
    select 1 from public.bookings
    where tests.is_demo(id)
      and not (created_at < now() and (created_at at time zone 'Europe/Madrid')::date < check_in)
  ),
  'demo (1.ª): todas se crearon antes de su entrada y antes de ahora'
);
select tests.ok(
  (select min(check_in) from public.bookings where tests.is_demo(id) and check_in <= public.today_madrid())
    >= public.today_madrid() - 366,
  'demo (1.ª): las pasadas están en los últimos 12 meses'
);
select tests.ok(
  exists (
    select 1 from public.bookings
    where tests.is_demo(id) and status = 'confirmed'
      and date_trunc('month', check_in) <> date_trunc('month', check_out - 1)
  ),
  'demo (1.ª): alguna estancia confirmada cruza de un mes al siguiente'
);
select tests.ok(
  not exists (
    select 1 from public.bookings b join public.houses h on h.id = b.house_id
    where tests.is_demo(b.id)
      and (b.total_price <> (b.check_out - b.check_in) * h.price_per_night or b.guests > h.max_guests)
  ),
  'demo (1.ª): R-03 y R-04 respetados (huéspedes <= capacidad; total = noches × precio)'
);

select tests.ok(
  (select count(*) from public.reviews r where tests.is_demo(r.booking_id)) = 4,
  'demo (1.ª): 4 valoraciones'
);
select tests.ok(
  not exists (
    select 1 from public.reviews r join public.bookings b on b.id = r.booking_id
    where tests.is_demo(r.booking_id)
      and not (
        b.status = 'confirmed' and b.check_out <= public.today_madrid()
        and r.house_id = b.house_id and r.guest_id = b.guest_id
        and r.created_at < now()
        and (r.created_at at time zone 'Europe/Madrid')::date >= b.check_out
      )
  ),
  'demo (1.ª): V-01 respetada: solo valoraciones de reservas confirmadas y terminadas, después de salir'
);
select tests.ok(
  (select count(*) from public.bookings b
   where tests.is_demo(b.id) and b.status = 'confirmed' and b.check_out <= public.today_madrid()
     and not exists (select 1 from public.reviews r where r.booking_id = b.id)) >= 2,
  'demo (1.ª): quedan al menos 2 pasadas confirmadas sin valorar'
);
select tests.ok(
  (select count(*) from public.bookings where not tests.is_demo(id)) = 1,
  'demo (1.ª): la reserva real del otro inquilino sigue ahí, intacta'
);

-- =============================================================================
-- 3. Segunda ejecución: no duplica nada
-- =============================================================================
\i /tmp/demo-history.sql

select tests.ok(tests.r02_trigger_enabled(), 'demo (2.ª): el trigger de R-02 queda activo');
select tests.ok(
  (select count(*) from public.bookings where tests.is_demo(id)) = 12
  and (select count(*) from public.reviews r where tests.is_demo(r.booking_id)) = 4
  and (select count(*) from public.bookings) = 13
  and (select count(*) from public.reviews) = 4,
  'demo (2.ª): idempotente, mismos recuentos (12 reservas y 4 valoraciones)'
);

-- =============================================================================
-- 4. R-01 y R-02 siguen aplicándose después del script
-- =============================================================================
select tests.ok(
  not exists (
    select 1
    from public.bookings a
    join public.bookings b
      on a.house_id = b.house_id and a.id < b.id
     and a.status = 'confirmed' and b.status = 'confirmed'
     and daterange(a.check_in, a.check_out, '[)') && daterange(b.check_in, b.check_out, '[)')
  ),
  'R-01: no hay reservas confirmadas solapadas en ninguna casa'
);

begin;
select tests.login('other');
select tests.throws(
  format(
    $$insert into public.bookings (house_id, check_in, check_out, guests) values (%L, %L, %L, 1)$$,
    tests.id('h1'), public.today_madrid() + 151, public.today_madrid() + 152
  ),
  '23P01', 'R-01: no se puede reservar encima de una futura de demostración', '%bookings_no_overlap%'
);
select tests.throws(
  format(
    $$insert into public.bookings (house_id, check_in, check_out, guests) values (%L, %L, %L, 1)$$,
    tests.id('h2'), public.today_madrid() - 3, public.today_madrid() - 1
  ),
  '23514', 'R-02: un inquilino no puede reservar en el pasado', '%anterior a hoy%'
);
select tests.logout();
select tests.throws(
  format(
    $$insert into public.bookings (house_id, guest_id, check_in, check_out, guests)
      values (%L, %L, %L, %L, 1)$$,
    tests.id('h4'), tests.id('other'), public.today_madrid() - 3, public.today_madrid() - 1
  ),
  '23514', 'R-02: tampoco como postgres (el trigger está activo de verdad)', '%anterior a hoy%'
);
rollback;

-- Las pasadas sin valorar sirven para probar «Valorar» en la app.
begin;
select tests.login('guest');
select tests.lives(
  $$insert into public.reviews (booking_id, rating, comment)
    select b.id, 4, 'Probando la app'
    from public.bookings b
    where tests.is_demo(b.id) and b.status = 'confirmed' and b.check_out <= public.today_madrid()
      and not exists (select 1 from public.reviews r where r.booking_id = b.id)
    order by b.check_in
    limit 1$$,
  'demo: el inquilino puede valorar (con RLS) una pasada confirmada sin valorar'
);
select tests.throws(
  $$insert into public.reviews (booking_id, rating)
    values ('d0000000-de00-4000-8000-000000000001', 1)$$,
  '23505', 'demo: una ya valorada por el script no se puede volver a valorar (V-02)'
);
rollback;

-- =============================================================================
-- 5. Si choca con una reserva confirmada real: falla y no inserta nada
-- =============================================================================
delete from public.bookings where tests.is_demo(id);
insert into public.bookings (id, house_id, guest_id, check_in, check_out, guests) values
  ('5a000000-0000-4000-8000-0000000000b2', tests.id('h1'), tests.id('other'),
   public.today_madrid() + 151, public.today_madrid() + 153, 1);

\set ON_ERROR_STOP off
\i /tmp/demo-history.sql
\set ON_ERROR_STOP on

select tests.ok(
  :'LAST_ERROR_MESSAGE' like '%se solapa con una reserva confirmada existente%',
  'demo: si choca con una reserva confirmada real falla con un mensaje claro (R-01)'
);
select tests.ok(
  not exists (select 1 from public.bookings where tests.is_demo(id))
  and not exists (select 1 from public.reviews),
  'demo: tras el choque no se ha insertado nada (todo en una transacción)'
);
select tests.ok(tests.r02_trigger_enabled(), 'demo: tras el choque el trigger de R-02 sigue activo');

-- =============================================================================
-- Limpieza (es el último test, pero se deja la base como estaba)
-- =============================================================================
delete from public.bookings;
delete from public.houses where host_id = tests.id('host');
delete from auth.users where id in (tests.id('host'), tests.id('guest'), tests.id('other'));
drop schema tests cascade;
