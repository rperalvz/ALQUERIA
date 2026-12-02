-- =============================================================================
-- Tests del flujo de valorar una estancia (T12). SOLO PARA TESTS LOCALES.
-- -----------------------------------------------------------------------------
-- Se ejecuta con supabase/tests/run.sh después de los stubs y las migraciones.
-- Todo ocurre dentro de una transacción que se deshace al final.
--
-- 10_rls_and_rules.sql ya cubre V-01..V-03 con reservas sueltas. Aquí se
-- prueba exactamente lo que hacen «Valorar estancia» y «Mis reservas»
-- (src/lib/reviews/create.ts y queries.ts) de punta a punta:
--   1. comprobación previa: la reserva (filtrada por guest_id) y si ya tiene
--      valoración;
--   2. INSERT con solo booking_id, rating y comment, como el guest;
--   3. «Mis reservas» lee todas sus valoraciones en una consulta;
--   4. la ficha pública (anon) ve la valoración nueva en su casa.
-- Más V-01 (ajena, cancelada, no terminada, sale hoy, host, anon), V-02, V-03
-- y que house_id/guest_id los fija el trigger aunque el cliente mande otros.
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
  ('h1',     'a1000000-0000-0000-0000-0000000000f1'),
  ('h2',     'a1000000-0000-0000-0000-0000000000f2');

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

-- INSERT de la app (create.ts): solo booking_id, rating y comment.
create function tests.review_sql(p_booking text, p_rating integer, p_comment text default '')
returns text
language sql stable as $$
  select format(
    'insert into public.reviews (booking_id, rating, comment) values (%L, %s, %L)',
    tests.booking(p_booking), p_rating, p_comment
  )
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

-- Reservas (como hace la app: futuras, sin total_price, guest_id ni status).
-- Luego "pasa el tiempo" y quedan así:
--   finished:    guest1, h1, -10..-7   (terminada: se valora)
--   finished2:   guest1, h1,  -6..-3   (terminada: límites de V-03)
--   ends_today:  guest1, h1,  -2..hoy  (sale hoy: ya se puede valorar)
--   ends_tmrw:   guest1, h1, hoy..+1   (sale mañana: aún no)
--   cancelled:   guest1, h2, -10..-7   (cancelada y pasada: no)
--   other:       guest2, h2,  -5..-3   (de otro inquilino)
select tests.login('guest1');
with created as (
  insert into public.bookings (house_id, check_in, check_out, guests) values
    (tests.id('h1'), public.today_madrid() + 100, public.today_madrid() + 103, 2)
  returning id
)
insert into tests.bookings select 'finished', id from created;
with created as (
  insert into public.bookings (house_id, check_in, check_out, guests) values
    (tests.id('h1'), public.today_madrid() + 110, public.today_madrid() + 113, 2)
  returning id
)
insert into tests.bookings select 'finished2', id from created;
with created as (
  insert into public.bookings (house_id, check_in, check_out, guests) values
    (tests.id('h1'), public.today_madrid() + 120, public.today_madrid() + 122, 1)
  returning id
)
insert into tests.bookings select 'ends_today', id from created;
with created as (
  insert into public.bookings (house_id, check_in, check_out, guests) values
    (tests.id('h1'), public.today_madrid() + 130, public.today_madrid() + 131, 1)
  returning id
)
insert into tests.bookings select 'ends_tmrw', id from created;
with created as (
  insert into public.bookings (house_id, check_in, check_out, guests) values
    (tests.id('h2'), public.today_madrid() + 100, public.today_madrid() + 103, 1)
  returning id
)
insert into tests.bookings select 'cancelled', id from created;

select tests.login('guest2');
with created as (
  insert into public.bookings (house_id, check_in, check_out, guests) values
    (tests.id('h2'), public.today_madrid() + 110, public.today_madrid() + 112, 1)
  returning id
)
insert into tests.bookings select 'other', id from created;

-- La cancelación, como siempre, por cancel_booking (mientras aún es futura).
select tests.login('guest1');
select tests.lives(
  format('select public.cancel_booking(%L)', tests.booking('cancelled')),
  'preparación: el guest cancela su reserva de h2'
);

-- "Pasa el tiempo" (como sistema, sin RLS).
select tests.logout();
update public.bookings set check_in = public.today_madrid() - 10, check_out = public.today_madrid() - 7
where id = tests.booking('finished');
update public.bookings set check_in = public.today_madrid() - 6, check_out = public.today_madrid() - 3
where id = tests.booking('finished2');
update public.bookings set check_in = public.today_madrid() - 2, check_out = public.today_madrid()
where id = tests.booking('ends_today');
update public.bookings set check_in = public.today_madrid(), check_out = public.today_madrid() + 1
where id = tests.booking('ends_tmrw');
update public.bookings set check_in = public.today_madrid() - 10, check_out = public.today_madrid() - 7
where id = tests.booking('cancelled');
update public.bookings set check_in = public.today_madrid() - 5, check_out = public.today_madrid() - 3
where id = tests.booking('other');

-- =============================================================================
-- 1. Comprobación previa de la app (create.ts / queries.ts)
-- =============================================================================
select tests.login('guest1');
select tests.ok(
  (select status = 'confirmed' and check_out <= public.today_madrid()
   from public.bookings
   where id = tests.booking('finished') and guest_id = auth.uid()),
  'previa: el guest lee su reserva terminada (id, status, check_out) filtrando por guest_id'
);
select tests.ok(
  not exists (
    select 1 from public.bookings where id = tests.booking('other') and guest_id = auth.uid()
  ),
  'previa: una reserva ajena no aparece (RLS + filtro guest_id)'
);
select tests.ok(
  not exists (select 1 from public.reviews where booking_id = tests.booking('finished')),
  'previa: aún no tiene valoración'
);

-- =============================================================================
-- 2. V-01: quién y qué se puede valorar
-- =============================================================================
select tests.login('guest2');
select tests.throws(
  tests.review_sql('finished', 5),
  '42501', 'V-01: un guest no valora la reserva de otro'
);
select tests.throws(
  format(
    $$insert into public.reviews (booking_id, house_id, guest_id, rating)
      values (%L, %L, %L, 5)$$,
    tests.booking('finished'), tests.id('h1'), tests.id('guest2')
  ),
  '42501', 'V-01: ni aunque mande su propio guest_id y la casa correcta'
);

select tests.login('host1');
select tests.throws(
  tests.review_sql('finished', 1),
  '42501', 'V-01: el anfitrión de la casa no valora reservas de sus casas'
);

select tests.login('anon');
select tests.throws(
  tests.review_sql('finished', 1),
  '42501', 'V-01: un visitante sin sesión no valora'
);

select tests.login('guest1');
select tests.throws(
  tests.review_sql('cancelled', 4),
  '42501', 'V-01: no se valora una reserva cancelada (aunque ya haya pasado)'
);
select tests.throws(
  tests.review_sql('ends_tmrw', 4),
  '42501', 'V-01: no se valora una estancia que sale mañana (aún no ha terminado)'
);
select tests.lives(
  tests.review_sql('ends_today', 4),
  'V-01: se valora una estancia que sale justo hoy (check_out = hoy en Madrid)'
);

-- =============================================================================
-- 3. INSERT de la app y trigger reviews_10_fill_from_booking
-- =============================================================================
select tests.lives(
  format(
    $$insert into public.reviews (booking_id, house_id, guest_id, rating, comment)
      values (%L, %L, %L, 5, 'Precioso')$$,
    tests.booking('finished'), tests.id('h2'), tests.id('guest2')
  ),
  'V-01: el guest valora su estancia confirmada y terminada'
);
select tests.ok(
  (select house_id = tests.id('h1') and guest_id = tests.id('guest1') and rating = 5
          and comment = 'Precioso'
   from public.reviews where booking_id = tests.booking('finished')),
  'trigger: house_id y guest_id salen de la reserva aunque el cliente mande otros'
);
select tests.ok(
  (select comment = '' from public.reviews where booking_id = tests.booking('ends_today')),
  'V-03: comentario vacío permitido (lo que envía la app sin comentario)'
);

-- =============================================================================
-- 4. V-02: una valoración por reserva
-- =============================================================================
select tests.throws(
  tests.review_sql('finished', 3, 'Cambio de opinión'),
  '23505', 'V-02: una segunda valoración de la misma reserva se rechaza', '%reviews_booking_id_key%'
);
select tests.throws(
  format('update public.reviews set rating = 1 where booking_id = %L', tests.booking('finished')),
  '42501', 'reviews: la valoración es definitiva (sin UPDATE)'
);
select tests.throws(
  format('delete from public.reviews where booking_id = %L', tests.booking('finished')),
  '42501', 'reviews: la valoración es definitiva (sin DELETE)'
);

-- =============================================================================
-- 5. V-03: nota 1–5 y comentario de 0 a 1000 caracteres
-- =============================================================================
select tests.throws(
  tests.review_sql('finished2', 0),
  '23514', 'V-03: rating 0 se rechaza', '%reviews_rating_range%'
);
select tests.throws(
  tests.review_sql('finished2', 6),
  '23514', 'V-03: rating 6 se rechaza', '%reviews_rating_range%'
);
select tests.throws(
  tests.review_sql('finished2', 3, repeat('a', 1001)),
  '23514', 'V-03: comentario de 1001 caracteres se rechaza', '%reviews_comment_length%'
);
select tests.lives(
  tests.review_sql('finished2', 1, repeat('😀', 1000)),
  'V-03: comentario de 1000 caracteres (contados como char_length) y rating 1 se aceptan'
);

-- =============================================================================
-- 6. «Mis reservas» y ficha pública
-- =============================================================================
select tests.ok(
  (select count(*) from public.reviews where guest_id = auth.uid()) = 3
  and (select array_agg(rating order by rating) from public.reviews where guest_id = auth.uid())
      = array[1, 4, 5]::smallint[],
  'Mis reservas: una sola consulta por guest_id devuelve todas sus valoraciones'
);

select tests.login('anon');
select tests.ok(
  (select count(*) from public.reviews where house_id = tests.id('h1')) = 3
  and (select round(avg(rating), 1) from public.reviews where house_id = tests.id('h1')) = 3.3,
  'ficha: un visitante ve las valoraciones nuevas de la casa (nº y media)'
);
select tests.ok(
  not exists (select 1 from public.reviews where house_id = tests.id('h2')),
  'ficha: los intentos rechazados no han dejado valoraciones en h2'
);

select tests.logout();
select tests.ok(
  (select count(*) from public.reviews) = 3,
  'reviews: solo existen las 3 valoraciones permitidas'
);

rollback;
