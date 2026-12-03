-- =============================================================================
-- Tests del flujo de reserva de la app (T08). SOLO PARA TESTS LOCALES.
-- -----------------------------------------------------------------------------
-- Se ejecuta con supabase/tests/run.sh después de los stubs y las migraciones.
-- Todo ocurre dentro de una transacción que se deshace al final.
--
-- 10_rls_and_rules.sql ya cubre R-01..R-06 a fondo. Aquí se prueba
-- exactamente lo que hace la Server Action de T08 (src/lib/bookings/create.ts):
--   INSERT (house_id, check_in, check_out, guests) ... RETURNING
-- sin enviar total_price, guest_id ni status, y leyendo de vuelta la fila, más
-- los casos límite que la app asume (precio con decimales, MAX_NIGHTS,
-- capacidad exacta, solape sobre una cancelada y fechas contiguas).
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
  ('hDec',   'a1000000-0000-0000-0000-0000000000d1'),
  ('hMax',   'a1000000-0000-0000-0000-0000000000d2'),
  ('bCan',   'b0000000-0000-0000-0000-0000000000c1');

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

-- Resultado del INSERT ... RETURNING que hace la app (se guarda para comprobarlo).
create table tests.returned (
  label text primary key,
  id uuid, guest_id uuid, status text, check_in date, check_out date,
  guests integer, total_price numeric
);
grant select, insert on tests.returned to public;

-- -----------------------------------------------------------------------------
-- Datos
--   hDec: 85,55 €/noche, máx. 3 huéspedes
--   hMax: precio máximo de numeric(10, 2), máx. 2 huéspedes
-- -----------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  (tests.id('host1'),  'host1@test.local',  '{"full_name": "Hugo Host",  "role": "host"}'),
  (tests.id('guest1'), 'guest1@test.local', '{"full_name": "Gema Guest", "role": "guest"}'),
  (tests.id('guest2'), 'guest2@test.local', '{"full_name": "Gil Guest",  "role": "guest"}');

insert into public.houses (id, host_id, title, province, price_per_night, max_guests, bedrooms) values
  (tests.id('hDec'), tests.id('host1'), 'Decimales', 'Teruel', 85.55, 3, 2),
  (tests.id('hMax'), tests.id('host1'), 'Carísima', 'Teruel', 99999999.99, 2, 1);

-- =============================================================================
-- El INSERT de la app: R-04, R-06 y lectura de la fila creada
-- =============================================================================
select tests.login('guest1');

with created as (
  insert into public.bookings (house_id, check_in, check_out, guests)
  values (tests.id('hDec'), public.today_madrid() + 10, public.today_madrid() + 13, 3)
  returning id, guest_id, status, check_in, check_out, guests, total_price
)
insert into tests.returned
select 'app', id, guest_id, status, check_in, check_out, guests, total_price from created;

select tests.ok(
  (select total_price from tests.returned where label = 'app') = 256.65,
  'R-04: 3 noches × 85,55 = 256,65 exactos (numeric), devuelto por RETURNING'
);
select tests.ok(
  (select guest_id from tests.returned where label = 'app') = tests.id('guest1')
  and (select status from tests.returned where label = 'app') = 'confirmed',
  'R-06: sin enviar guest_id ni status, la reserva queda a nombre del guest y confirmada'
);
select tests.ok(
  (select guests from tests.returned where label = 'app') = 3,
  'R-03: se acepta exactamente max_guests huéspedes'
);
select tests.ok(
  (select count(*) from public.bookings) = 1,
  'el guest puede leer de vuelta su reserva recién creada (RLS de SELECT)'
);

-- R-04: aunque un cliente malicioso enviara total_price, se ignora.
with created as (
  insert into public.bookings (house_id, check_in, check_out, guests, total_price)
  values (tests.id('hDec'), public.today_madrid() + 20, public.today_madrid() + 21, 1, 0.01)
  returning id, guest_id, status, check_in, check_out, guests, total_price
)
insert into tests.returned
select 'tampered', id, guest_id, status, check_in, check_out, guests, total_price from created;

select tests.ok(
  (select total_price from tests.returned where label = 'tampered') = 85.55,
  'R-04: el total_price enviado por el cliente (0,01) se sustituye por 1 × 85,55'
);

-- MAX_NIGHTS (90) con el precio máximo cabe en total_price numeric(12, 2).
with created as (
  insert into public.bookings (house_id, check_in, check_out, guests)
  values (tests.id('hMax'), public.today_madrid() + 1, public.today_madrid() + 91, 1)
  returning id, guest_id, status, check_in, check_out, guests, total_price
)
insert into tests.returned
select 'max', id, guest_id, status, check_in, check_out, guests, total_price from created;

select tests.ok(
  (select total_price from tests.returned where label = 'max') = 8999999999.10,
  'R-04: 90 noches × 99.999.999,99 = 8.999.999.999,10 cabe en numeric(12, 2)'
);

-- =============================================================================
-- R-01: solapes, fechas contiguas y canceladas
-- =============================================================================
select tests.login('guest2');
select tests.throws(
  $$insert into public.bookings (house_id, check_in, check_out, guests)
    values (tests.id('hDec'), public.today_madrid() + 12, public.today_madrid() + 14, 1)$$,
  '23P01', 'R-01: otro guest no puede solapar una reserva confirmada', '%bookings_no_overlap%'
);
select tests.throws(
  $$insert into public.bookings (house_id, check_in, check_out, guests)
    values (tests.id('hDec'), public.today_madrid() + 9, public.today_madrid() + 14, 1)$$,
  '23P01', 'R-01: una reserva que envuelve a otra se rechaza', '%bookings_no_overlap%'
);
select tests.ok(
  (select count(*) from public.bookings) = 0,
  'R-01: el guest2 no tiene ninguna reserva tras los intentos rechazados'
);
select tests.throws(
  $$insert into public.bookings (house_id, check_in, check_out, guests)
    values (tests.id('hDec'), public.today_madrid() + 7, public.today_madrid() + 11, 1)$$,
  '23P01', 'R-01: un solape de un solo día se rechaza', '%bookings_no_overlap%'
);
-- Contiguas por los dos lados: salida = entrada de la otra (rango [)).
with created as (
  insert into public.bookings (house_id, check_in, check_out, guests)
  values (tests.id('hDec'), public.today_madrid() + 8, public.today_madrid() + 10, 1)
  returning id, guest_id, status, check_in, check_out, guests, total_price
)
insert into tests.returned
select 'before', id, guest_id, status, check_in, check_out, guests, total_price from created;
with created as (
  insert into public.bookings (house_id, check_in, check_out, guests)
  values (tests.id('hDec'), public.today_madrid() + 13, public.today_madrid() + 15, 1)
  returning id, guest_id, status, check_in, check_out, guests, total_price
)
insert into tests.returned
select 'after', id, guest_id, status, check_in, check_out, guests, total_price from created;
select tests.ok(
  exists (select 1 from tests.returned where label = 'before')
  and exists (select 1 from tests.returned where label = 'after'),
  'R-01: se puede salir el día que entra otra reserva y entrar el día que sale'
);

-- Una reserva CANCELADA no bloquea sus fechas (la crea el sistema, ya cancelada).
select tests.logout();
insert into public.bookings
  (id, house_id, guest_id, check_in, check_out, guests, status, cancelled_by, cancelled_at)
values
  (tests.id('bCan'), tests.id('hDec'), tests.id('guest1'),
   public.today_madrid() + 30, public.today_madrid() + 35, 1, 'cancelled', tests.id('guest1'), now());

select tests.login('guest2');
with created as (
  insert into public.bookings (house_id, check_in, check_out, guests)
  values (tests.id('hDec'), public.today_madrid() + 31, public.today_madrid() + 34, 2)
  returning id, guest_id, status, check_in, check_out, guests, total_price
)
insert into tests.returned
select 'over-cancelled', id, guest_id, status, check_in, check_out, guests, total_price from created;
select tests.ok(
  (select status from tests.returned where label = 'over-cancelled') = 'confirmed',
  'R-01: se puede reservar sobre las fechas de una reserva cancelada'
);

-- =============================================================================
-- R-02, R-03, R-05, R-06: los errores que traduce la app
-- =============================================================================
select tests.throws(
  $$insert into public.bookings (house_id, check_in, check_out, guests)
    values (tests.id('hDec'), public.today_madrid() - 1, public.today_madrid() + 1, 1)$$,
  '23514', 'R-02: entrada anterior a hoy → 23514 (campo entrada en la app)', '%anterior a hoy%'
);
select tests.throws(
  $$insert into public.bookings (house_id, check_in, check_out, guests)
    values (tests.id('hDec'), public.today_madrid() + 50, public.today_madrid() + 50, 1)$$,
  '23514', 'R-02: salida igual a la entrada → 23514 (campo salida en la app)',
  '%bookings_check_out_after_check_in%'
);
select tests.throws(
  $$insert into public.bookings (house_id, check_in, check_out, guests)
    values (tests.id('hDec'), public.today_madrid() + 50, public.today_madrid() + 52, 4)$$,
  '23514', 'R-03: max_guests + 1 → 23514 con el máximo en el mensaje', '%entre 1 y 3%'
);
select tests.throws(
  $$insert into public.bookings (house_id, check_in, check_out, guests)
    values ('deadbeef-0000-0000-0000-000000000000', public.today_madrid() + 50, public.today_madrid() + 52, 1)$$,
  '23503', 'casa inexistente → 23503', '%casa no existe%'
);

select tests.login('host1');
select tests.throws(
  $$insert into public.bookings (house_id, check_in, check_out, guests)
    values (tests.id('hDec'), public.today_madrid() + 60, public.today_madrid() + 62, 1)$$,
  '42501', 'R-06: un anfitrión (sin rol guest) no reserva, ni siquiera su casa → 42501 (R-05 se aísla en 10_rls_and_rules.sql)'
);

select tests.login('anon');
select tests.throws(
  $$insert into public.bookings (house_id, check_in, check_out, guests)
    values (tests.id('hDec'), public.today_madrid() + 60, public.today_madrid() + 62, 1)$$,
  '42501', 'R-06: un visitante sin sesión no reserva → 42501'
);

rollback;
