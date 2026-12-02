-- =============================================================================
-- Tests de esquema, RLS y reglas de negocio (T03) y de la privacidad de los
-- perfiles (T05, P-01). SOLO PARA TESTS LOCALES.
-- -----------------------------------------------------------------------------
-- Se ejecuta con supabase/tests/run.sh después de los stubs y las migraciones.
-- Todo ocurre dentro de una transacción que se deshace al final.
--
-- Cada comprobación emite `NOTICE: ok - <descripción>`; la primera que falla
-- aborta el script con `FALLO <descripción>: <motivo>`.
--
-- Usuarios simulados: tests.login('<nombre>') cambia al rol `authenticated`
-- (o `anon`) y fija request.jwt.claim.sub, igual que hace Supabase con el JWT.
-- tests.logout() vuelve a postgres, que hace de "sistema" (p. ej. el servicio
-- de Auth o el paso del tiempo).
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- Utilidades de test
-- -----------------------------------------------------------------------------
create schema tests;
grant usage on schema tests to public;

create table tests.ids (name text primary key, id uuid not null unique);
grant select on tests.ids to public;

insert into tests.ids (name, id) values
  ('host1',   '11111111-1111-1111-1111-111111111111'),
  ('host2',   '22222222-2222-2222-2222-222222222222'),
  ('guest1',  '33333333-3333-3333-3333-333333333333'),
  ('guest2',  '44444444-4444-4444-4444-444444444444'),
  ('house1',  'a1000000-0000-0000-0000-000000000001'),
  ('house2',  'a2000000-0000-0000-0000-000000000002'),
  ('photo1',  'f1000000-0000-0000-0000-000000000001'),
  ('b1',      'b0000000-0000-0000-0000-000000000001'),
  ('b2',      'b0000000-0000-0000-0000-000000000002'),
  ('b3',      'b0000000-0000-0000-0000-000000000003'),
  ('b4',      'b0000000-0000-0000-0000-000000000004'),
  ('b5',      'b0000000-0000-0000-0000-000000000005'),
  ('b6',      'b0000000-0000-0000-0000-000000000006'),
  ('b7',      'b0000000-0000-0000-0000-000000000007'),
  ('b8',      'b0000000-0000-0000-0000-000000000008'),
  ('b9',      'b0000000-0000-0000-0000-000000000009'),
  ('house3',  'a3000000-0000-0000-0000-000000000003'),
  ('house_of_guest1', 'a9000000-0000-0000-0000-000000000009'),
  ('tz1',     'c0000000-0000-0000-0000-000000000001'),
  ('tz2',     'c0000000-0000-0000-0000-000000000002'),
  ('tz3',     'c0000000-0000-0000-0000-000000000003'),
  ('missing', 'deadbeef-0000-0000-0000-000000000000');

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
    if tests.id(p_name) is null then
      raise exception 'tests.login: usuario desconocido %', p_name;
    end if;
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

-- La sentencia debe ejecutarse sin error.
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

-- La sentencia debe fallar con el SQLSTATE indicado (y, si se pasa, con un
-- mensaje que encaje con el patrón ILIKE). Los cambios se deshacen.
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

-- =============================================================================
-- D-05 · RLS en todas las tablas y funciones SECURITY DEFINER seguras
-- =============================================================================
select tests.ok(
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p')) = 5,
  'esquema: public tiene las 5 tablas del modelo'
);

select tests.ok(
  not exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity
  ),
  'D-05: todas las tablas de public tienen RLS activado'
);

select tests.ok(
  not exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
      and not exists (select 1 from pg_policy pol where pol.polrelid = c.oid)
  ),
  'D-05: todas las tablas de public tienen políticas explícitas'
);

select tests.ok(
  not exists (
    select 1 from pg_policy pol
    where pol.polrelid = 'public.bookings'::regclass and pol.polcmd in ('w', 'd', '*')
  ),
  'C-05: bookings no tiene políticas de UPDATE ni DELETE'
);

select tests.ok(
  not exists (
    select 1 from pg_policy pol
    where pol.polrelid = 'public.reviews'::regclass and pol.polcmd in ('w', 'd', '*')
  ),
  'reviews: no tiene políticas de UPDATE ni DELETE'
);

select tests.ok(
  not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and not ('search_path=""' = any (coalesce(p.proconfig, '{}')))
  ),
  'funciones de public: todas con search_path vacío'
);

select tests.ok(
  not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosrc ilike '%current_date%'
  )
  and not exists (
    select 1 from pg_policies pol
    where pol.schemaname = 'public'
      and (coalesce(pol.qual, '') ilike '%current_date%'
           or coalesce(pol.with_check, '') ilike '%current_date%')
  ),
  'hoy = today_madrid(): ninguna función ni política usa current_date'
);

select tests.ok(
  (select p.prosecdef from pg_proc p where p.oid = 'public.cancel_booking(uuid)'::regprocedure)
  and (select p.prosecdef from pg_proc p where p.oid = 'public.handle_new_user()'::regprocedure),
  'cancel_booking y handle_new_user son SECURITY DEFINER'
);

select tests.ok(
  exists (select 1 from storage.buckets where id = 'house-photos' and public),
  'storage: existe el bucket público house-photos'
);

-- =============================================================================
-- Registro: el trigger de auth.users crea el perfil
-- =============================================================================
select tests.throws(
  $$insert into auth.users (raw_user_meta_data)
    values ('{"full_name": "Sin Rol"}')$$,
  '22023', 'registro: sin rol se rechaza con mensaje claro', '%rol es obligatorio%'
);

select tests.throws(
  $$insert into auth.users (raw_user_meta_data)
    values ('{"full_name": "Admin", "role": "admin"}')$$,
  '22023', 'registro: rol inválido se rechaza', '%rol es obligatorio%admin%'
);

select tests.throws(
  $$insert into auth.users (raw_user_meta_data) values (null)$$,
  '22023', 'registro: sin metadatos se rechaza', '%rol es obligatorio%'
);

select tests.throws(
  $$insert into auth.users (raw_user_meta_data)
    values ('{"full_name": "   ", "role": "guest"}')$$,
  '22023', 'registro: sin nombre se rechaza', '%full_name%'
);

insert into auth.users (id, email, raw_user_meta_data) values
  (tests.id('host1'),  'host1@test.local',  '{"full_name": "Hugo Host",   "role": "host"}'),
  (tests.id('host2'),  'host2@test.local',  '{"full_name": "Helena Host", "role": "host"}'),
  (tests.id('guest1'), 'guest1@test.local', '{"full_name": "Gema Guest",  "role": "guest"}'),
  (tests.id('guest2'), 'guest2@test.local', '{"full_name": "Gus Guest",   "role": "guest"}');

select tests.ok(
  (select count(*) from public.profiles) = 4
  and (select role from public.profiles where id = tests.id('host1')) = 'host'
  and (select role from public.profiles where id = tests.id('guest1')) = 'guest'
  and (select full_name from public.profiles where id = tests.id('guest1')) = 'Gema Guest',
  'registro: se crea el perfil con full_name y role de los metadatos'
);

-- =============================================================================
-- profiles: solo se edita el nombre propio, rol inmutable
-- (la lectura la restringe P-01: ver la sección P-01 al final)
-- =============================================================================
select tests.login('anon');
select tests.throws(
  $$select count(*) from public.profiles$$,
  '42501', 'P-01: anon no lee la tabla profiles'
);
select tests.throws(
  $$update public.profiles set full_name = 'X' where id = tests.id('host1')$$,
  '42501', 'profiles: anon no puede actualizar perfiles'
);

select tests.login('guest1');
select tests.lives(
  $$update public.profiles set full_name = 'Gema G.' where id = auth.uid()$$,
  'profiles: el usuario cambia su propio nombre'
);
select tests.ok(
  (select full_name from public.profiles where id = tests.id('guest1')) = 'Gema G.',
  'profiles: el nombre propio queda actualizado'
);
select tests.throws(
  $$update public.profiles set role = 'host' where id = auth.uid()$$,
  '42501', 'profiles: el rol es inmutable para el propio usuario'
);
select tests.throws(
  $$update public.profiles set id = gen_random_uuid() where id = auth.uid()$$,
  '42501', 'profiles: el id no se puede cambiar'
);
select tests.lives(
  $$update public.profiles set full_name = 'Hackeado' where id = tests.id('host1')$$,
  'profiles: update del perfil ajeno no da error...'
);
select tests.logout();
select tests.ok(
  (select full_name from public.profiles where id = tests.id('host1')) = 'Hugo Host',
  '...pero no modifica el perfil ajeno'
);
select tests.login('guest1');
select tests.throws(
  $$insert into public.profiles (id, full_name, role) values (gen_random_uuid(), 'X', 'host')$$,
  '42501', 'profiles: un cliente no crea perfiles'
);
select tests.throws(
  $$delete from public.profiles where id = auth.uid()$$,
  '42501', 'profiles: un cliente no borra perfiles'
);

-- =============================================================================
-- houses y house_photos: H-01 y H-02
-- =============================================================================
select tests.login('host1');
select tests.lives(
  $$insert into public.houses (id, title, province, price_per_night, max_guests, bedrooms)
    values (tests.id('house1'), 'Casa del Olivo', 'Teruel', 100, 4, 2)$$,
  'H-01: un host crea una casa (host_id = auth.uid() por defecto)'
);
select tests.ok(
  (select host_id from public.houses where id = tests.id('house1')) = tests.id('host1'),
  'H-01: la casa queda a nombre del host'
);
select tests.throws(
  $$insert into public.houses (host_id, title, province, price_per_night, max_guests, bedrooms)
    values (tests.id('host2'), 'Casa ajena', 'Soria', 50, 2, 1)$$,
  '42501', 'H-01: un host no crea casas a nombre de otro'
);

select tests.throws(
  $$insert into public.houses (title, province, price_per_night, max_guests, bedrooms)
    values ('Gratis', 'Soria', 0, 2, 1)$$,
  '23514', 'H-02: price_per_night = 0 se rechaza', '%houses_price_per_night_positive%'
);
select tests.throws(
  $$insert into public.houses (title, province, price_per_night, max_guests, bedrooms)
    values ('Negativa', 'Soria', -10, 2, 1)$$,
  '23514', 'H-02: price_per_night negativo se rechaza', '%houses_price_per_night_positive%'
);
select tests.throws(
  $$insert into public.houses (title, province, price_per_night, max_guests, bedrooms)
    values ('Sin huéspedes', 'Soria', 50, 0, 1)$$,
  '23514', 'H-02: max_guests = 0 se rechaza', '%houses_max_guests_min_1%'
);
select tests.throws(
  $$insert into public.houses (title, province, price_per_night, max_guests, bedrooms)
    values ('Sin dormitorios', 'Soria', 50, 2, 0)$$,
  '23514', 'H-02: bedrooms = 0 se rechaza', '%houses_bedrooms_min_1%'
);

select tests.lives(
  $$insert into public.house_photos (id, house_id, path, position)
    values (tests.id('photo1'), tests.id('house1'), tests.id('house1') || '/1.webp', 1)$$,
  'H-01: el host propietario añade fotos a su casa'
);

select tests.login('host2');
select tests.lives(
  $$insert into public.houses (id, title, province, price_per_night, max_guests, bedrooms)
    values (tests.id('house2'), 'Masía del Pinar', 'Castellón', 80, 2, 1)$$,
  'H-01: otro host crea su propia casa'
);
select tests.lives(
  $$update public.houses set title = 'Robada' where id = tests.id('house1')$$,
  'H-01: update de casa ajena no da error...'
);
select tests.lives(
  $$delete from public.houses where id = tests.id('house1')$$,
  'H-01: delete de casa ajena no da error...'
);
select tests.ok(
  (select title from public.houses where id = tests.id('house1')) = 'Casa del Olivo',
  '...pero la casa ajena sigue intacta'
);
select tests.throws(
  $$insert into public.house_photos (house_id, path, position)
    values (tests.id('house1'), 'x/2.webp', 2)$$,
  '42501', 'H-01: un host no añade fotos a casas ajenas'
);
select tests.lives(
  $$update public.house_photos set path = 'hack.webp' where id = tests.id('photo1')$$,
  'H-01: update de foto ajena no da error...'
);
select tests.lives(
  $$delete from public.house_photos where id = tests.id('photo1')$$,
  'H-01: delete de foto ajena no da error...'
);
select tests.ok(
  (select path from public.house_photos where id = tests.id('photo1')) = tests.id('house1') || '/1.webp',
  '...pero la foto ajena sigue intacta'
);

select tests.login('guest1');
select tests.throws(
  $$insert into public.houses (title, province, price_per_night, max_guests, bedrooms)
    values ('Casa de guest', 'Soria', 50, 2, 1)$$,
  '42501', 'H-01: un guest no crea casas'
);
select tests.throws(
  $$insert into public.house_photos (house_id, path, position)
    values (tests.id('house1'), 'x/3.webp', 3)$$,
  '42501', 'H-01: un guest no añade fotos'
);

select tests.login('anon');
select tests.throws(
  $$insert into public.houses (title, province, price_per_night, max_guests, bedrooms)
    values ('Anónima', 'Soria', 50, 2, 1)$$,
  '42501', 'H-01: anon no crea casas'
);
select tests.ok(
  (select count(*) from public.houses) = 2 and (select count(*) from public.house_photos) = 1,
  'houses/house_photos: lectura pública (anon)'
);

select tests.login('host1');
select tests.lives(
  $$update public.houses set title = 'Casa del Olivo Viejo' where id = tests.id('house1')$$,
  'H-01: el host propietario edita su casa'
);
select tests.ok(
  (select title from public.houses where id = tests.id('house1')) = 'Casa del Olivo Viejo',
  'H-01: la edición del propietario se guarda'
);
select tests.throws(
  $$update public.houses set host_id = tests.id('host2') where id = tests.id('house1')$$,
  '42501', 'H-01: el host no puede traspasar su casa a otro'
);
select tests.throws(
  $$update public.houses set max_guests = 0 where id = tests.id('house1')$$,
  '23514', 'H-02: tampoco se acepta en un update'
);
select tests.lives(
  $$insert into public.house_photos (house_id, path, position)
    values (tests.id('house1'), tests.id('house1') || '/2.webp', 2)$$,
  'H-01: el host propietario añade otra foto'
);
select tests.lives(
  $$delete from public.house_photos where house_id = tests.id('house1') and position = 2$$,
  'H-01: el host propietario borra una foto de su casa'
);
select tests.ok(
  (select count(*) from public.house_photos where house_id = tests.id('house1')) = 1,
  'H-01: la foto del propietario queda borrada'
);

-- =============================================================================
-- bookings: R-01..R-06
-- =============================================================================
-- house1: 100 €/noche, máx. 4 huéspedes (host1) · house2: 80 €/noche, máx. 2 (host2)
select tests.login('guest1');
select tests.lives(
  $$insert into public.bookings (id, house_id, check_in, check_out, guests, total_price)
    values (tests.id('b1'), tests.id('house1'), public.today_madrid() + 10, public.today_madrid() + 13, 2, 1)$$,
  'R-06: un guest crea una reserva a su nombre'
);
select tests.ok(
  (select total_price from public.bookings where id = tests.id('b1')) = 300.00,
  'R-04: total_price = 3 noches × 100 (se ignora el 1 enviado por el cliente)'
);
select tests.ok(
  (select guest_id from public.bookings where id = tests.id('b1')) = tests.id('guest1')
  and (select status from public.bookings where id = tests.id('b1')) = 'confirmed',
  'R-06: la reserva queda a nombre del guest y confirmada'
);
select tests.lives(
  $$insert into public.bookings (id, house_id, check_in, check_out, guests)
    values (tests.id('b3'), tests.id('house2'), public.today_madrid(), public.today_madrid() + 1, 2)$$,
  'R-02: se puede reservar con entrada hoy'
);
select tests.ok(
  (select total_price from public.bookings where id = tests.id('b3')) = 80.00,
  'R-04: total_price se calcula aunque el cliente no lo envíe'
);
select tests.throws(
  $$insert into public.bookings (house_id, check_in, check_out, guests)
    values (tests.id('house1'), public.today_madrid() + 10, public.today_madrid() + 13, 1)$$,
  '23P01', 'R-01: misma casa y mismas fechas se rechaza', '%bookings_no_overlap%'
);

select tests.login('guest2');
select tests.throws(
  $$insert into public.bookings (house_id, check_in, check_out, guests)
    values (tests.id('house1'), public.today_madrid() + 12, public.today_madrid() + 14, 1)$$,
  '23P01', 'R-01: insert solapado por el final se rechaza (aunque sea de otro guest)', '%bookings_no_overlap%'
);
select tests.throws(
  $$insert into public.bookings (house_id, check_in, check_out, guests)
    values (tests.id('house1'), public.today_madrid() + 5, public.today_madrid() + 11, 1)$$,
  '23P01', 'R-01: insert solapado por el inicio se rechaza', '%bookings_no_overlap%'
);
select tests.throws(
  $$insert into public.bookings (house_id, check_in, check_out, guests)
    values (tests.id('house1'), public.today_madrid() + 11, public.today_madrid() + 12, 1)$$,
  '23P01', 'R-01: insert contenido en otra reserva se rechaza', '%bookings_no_overlap%'
);
select tests.lives(
  $$insert into public.bookings (id, house_id, check_in, check_out, guests)
    values (tests.id('b2'), tests.id('house1'), public.today_madrid() + 13, public.today_madrid() + 15, 4)$$,
  'R-01: entrar el día que sale la reserva anterior está permitido'
);
select tests.lives(
  $$insert into public.bookings (house_id, check_in, check_out, guests)
    values (tests.id('house2'), public.today_madrid() + 10, public.today_madrid() + 13, 1)$$,
  'R-01: las mismas fechas en otra casa están permitidas'
);

select tests.throws(
  $$insert into public.bookings (house_id, check_in, check_out, guests)
    values (tests.id('house1'), public.today_madrid() + 30, public.today_madrid() + 30, 1)$$,
  '23514', 'R-02: check_out = check_in se rechaza', '%bookings_check_out_after_check_in%'
);
select tests.throws(
  $$insert into public.bookings (house_id, check_in, check_out, guests)
    values (tests.id('house1'), public.today_madrid() + 31, public.today_madrid() + 30, 1)$$,
  '23514', 'R-02: check_out < check_in se rechaza', '%bookings_check_out_after_check_in%'
);
select tests.throws(
  $$insert into public.bookings (house_id, check_in, check_out, guests)
    values (tests.id('house1'), public.today_madrid() - 1, public.today_madrid() + 2, 1)$$,
  '23514', 'R-02: check_in anterior a hoy se rechaza', '%anterior a hoy%'
);

select tests.throws(
  $$insert into public.bookings (house_id, check_in, check_out, guests)
    values (tests.id('house1'), public.today_madrid() + 60, public.today_madrid() + 62, 5)$$,
  '23514', 'R-03: más huéspedes que max_guests se rechaza', '%entre 1 y 4%'
);
select tests.throws(
  $$insert into public.bookings (house_id, check_in, check_out, guests)
    values (tests.id('house1'), public.today_madrid() + 60, public.today_madrid() + 62, 0)$$,
  '23514', 'R-03: 0 huéspedes se rechaza', '%entre 1 y 4%'
);
select tests.throws(
  $$insert into public.bookings (house_id, check_in, check_out, guests)
    values (tests.id('missing'), public.today_madrid() + 60, public.today_madrid() + 62, 1)$$,
  '23503', 'reservas: una casa inexistente se rechaza', '%casa no existe%'
);

select tests.throws(
  $$insert into public.bookings (house_id, guest_id, check_in, check_out, guests)
    values (tests.id('house1'), tests.id('guest1'), public.today_madrid() + 70, public.today_madrid() + 72, 1)$$,
  '42501', 'R-06: un guest no reserva a nombre de otro'
);
select tests.throws(
  $$insert into public.bookings (house_id, check_in, check_out, guests, status)
    values (tests.id('house1'), public.today_madrid() + 70, public.today_madrid() + 72, 1, 'cancelled')$$,
  '42501', 'R-06: no se crea una reserva con status cancelled (lo rechaza RLS, no el CHECK)'
);
select tests.throws(
  $$insert into public.bookings (house_id, check_in, check_out, guests, cancelled_by)
    values (tests.id('house1'), public.today_madrid() + 70, public.today_madrid() + 72, 1, tests.id('guest2'))$$,
  '42501', 'R-06: no se acepta cancelled_by en el insert'
);
select tests.throws(
  $$insert into public.bookings (house_id, check_in, check_out, guests, cancelled_at)
    values (tests.id('house1'), public.today_madrid() + 70, public.today_madrid() + 72, 1, now())$$,
  '42501', 'R-06: no se acepta cancelled_at en el insert'
);

-- R-05 aislada: un usuario con rol guest que además es propietario de una casa
-- (situación creada por el sistema, que se salta RLS). Rol, guest_id y status
-- son válidos, así que solo la cláusula R-05 de la política puede rechazarla.
select tests.logout();
insert into public.houses (id, host_id, title, province, price_per_night, max_guests, bedrooms)
values (tests.id('house_of_guest1'), tests.id('guest1'), 'Casa de Gema', 'Huesca', 60, 4, 2);
select tests.login('guest1');
select tests.throws(
  $$insert into public.bookings (house_id, check_in, check_out, guests)
    values (tests.id('house_of_guest1'), public.today_madrid() + 80, public.today_madrid() + 82, 1)$$,
  '42501', 'R-05: nadie reserva una casa propia (aunque tenga rol guest)'
);
select tests.logout();
select tests.ok(
  not exists (select 1 from public.bookings where house_id = tests.id('house_of_guest1')),
  'R-05: no se ha creado ninguna reserva sobre la casa propia'
);
delete from public.houses where id = tests.id('house_of_guest1');

select tests.login('host1');
select tests.throws(
  $$insert into public.bookings (house_id, check_in, check_out, guests)
    values (tests.id('house1'), public.today_madrid() + 80, public.today_madrid() + 82, 1)$$,
  '42501', 'R-05/R-06: un host no reserva su propia casa'
);
select tests.throws(
  $$insert into public.bookings (house_id, check_in, check_out, guests)
    values (tests.id('house2'), public.today_madrid() + 80, public.today_madrid() + 82, 1)$$,
  '42501', 'R-06: un host no reserva tampoco casas ajenas'
);

select tests.login('anon');
select tests.throws(
  $$insert into public.bookings (house_id, guest_id, check_in, check_out, guests)
    values (tests.id('house1'), tests.id('guest1'), public.today_madrid() + 80, public.today_madrid() + 82, 1)$$,
  '42501', 'R-06: anon no crea reservas'
);

-- =============================================================================
-- bookings: visibilidad
-- =============================================================================
-- Estado: b1 (guest1, house1), b2 (guest2, house1), b3 (guest1, house2) y una
-- reserva de guest2 en house2.
select tests.login('anon');
select tests.throws(
  $$select count(*) from public.bookings$$,
  '42501', 'visibilidad: anon no ve reservas'
);

select tests.login('guest1');
select tests.ok(
  (select count(*) from public.bookings) = 2
  and not exists (select 1 from public.bookings where guest_id <> tests.id('guest1')),
  'visibilidad: un guest solo ve sus reservas'
);

select tests.login('guest2');
select tests.ok(
  (select count(*) from public.bookings) = 2
  and not exists (select 1 from public.bookings where id = tests.id('b1')),
  'visibilidad: un guest no ve las reservas de otro guest'
);

select tests.login('host1');
select tests.ok(
  (select count(*) from public.bookings) = 2
  and not exists (select 1 from public.bookings where house_id <> tests.id('house1')),
  'visibilidad: un host ve las reservas de sus casas (y solo esas)'
);

select tests.login('host2');
select tests.ok(
  (select count(*) from public.bookings) = 2
  and not exists (select 1 from public.bookings where house_id = tests.id('house1')),
  'visibilidad: un host no ve las reservas de casas de otros'
);

-- =============================================================================
-- C-05: sin UPDATE ni DELETE directos
-- =============================================================================
select tests.login('guest1');
select tests.throws(
  $$update public.bookings set status = 'cancelled', cancelled_at = now() where id = tests.id('b1')$$,
  '42501', 'C-05: el guest no puede hacer UPDATE directo de su reserva'
);
select tests.throws(
  $$update public.bookings set total_price = 1 where id = tests.id('b1')$$,
  '42501', 'C-05: el guest no puede cambiar el precio por UPDATE'
);
select tests.throws(
  $$delete from public.bookings where id = tests.id('b1')$$,
  '42501', 'C-05: el guest no puede borrar su reserva'
);

select tests.login('host1');
select tests.throws(
  $$update public.bookings set status = 'cancelled', cancelled_at = now() where id = tests.id('b1')$$,
  '42501', 'C-05: el host no puede hacer UPDATE directo de reservas de su casa'
);
select tests.throws(
  $$delete from public.bookings where id = tests.id('b1')$$,
  '42501', 'C-05: el host no puede borrar reservas de su casa'
);

select tests.logout();
select tests.ok(
  (select status from public.bookings where id = tests.id('b1')) = 'confirmed'
  and (select total_price from public.bookings where id = tests.id('b1')) = 300.00,
  'C-05: la reserva sigue intacta tras los intentos'
);

-- =============================================================================
-- cancel_booking: C-01..C-04
-- =============================================================================
select tests.login('anon');
select tests.throws(
  $$select public.cancel_booking(tests.id('b1'))$$,
  '42501', 'C-01: anon no puede ejecutar cancel_booking', '%permission denied%'
);

select tests.login('guest2');
select tests.throws(
  $$select public.cancel_booking(tests.id('b1'))$$,
  '42501', 'C-01: un guest no cancela reservas ajenas', '%No tienes permiso%'
);
select tests.throws(
  $$select public.cancel_booking(tests.id('missing'))$$,
  'P0002', 'cancel_booking: reserva inexistente', '%no existe%'
);

select tests.login('host2');
select tests.throws(
  $$select public.cancel_booking(tests.id('b1'))$$,
  '42501', 'C-01: un host no cancela reservas de casas ajenas', '%No tienes permiso%'
);

select tests.login('guest1');
select tests.lives(
  $$select public.cancel_booking(tests.id('b1'))$$,
  'C-01: el guest cancela su propia reserva futura'
);
select tests.ok(
  exists (
    select 1 from public.bookings
    where id = tests.id('b1')
      and status = 'cancelled'
      and cancelled_by = tests.id('guest1')
      and cancelled_at is not null
      and total_price = 300.00
  ),
  'C-03: la reserva no se borra; guarda status, cancelled_by y cancelled_at'
);
select tests.throws(
  $$select public.cancel_booking(tests.id('b1'))$$,
  '55000', 'C-02: una reserva ya cancelada no se vuelve a cancelar', '%ya está cancelada%'
);
select tests.throws(
  $$select public.cancel_booking(tests.id('b3'))$$,
  '55000', 'C-02: una reserva que empieza hoy (en curso) no se cancela', '%posterior a hoy%'
);

select tests.login('host1');
select tests.lives(
  $$select public.cancel_booking(tests.id('b2'))$$,
  'C-01: el host cancela una reserva de su casa'
);
select tests.ok(
  (select cancelled_by from public.bookings where id = tests.id('b2')) = tests.id('host1'),
  'C-03: cancelled_by registra al host que canceló'
);

-- C-02 con una reserva pasada: se crea como futura y luego "pasa el tiempo".
select tests.login('guest1');
select tests.lives(
  $$insert into public.bookings (id, house_id, check_in, check_out, guests)
    values (tests.id('b4'), tests.id('house2'), public.today_madrid() + 20, public.today_madrid() + 22, 1)$$,
  'preparación: reserva b4'
);
select tests.logout();
update public.bookings
set check_in = public.today_madrid() - 5, check_out = public.today_madrid() - 2
where id = tests.id('b4');
select tests.login('guest1');
select tests.throws(
  $$select public.cancel_booking(tests.id('b4'))$$,
  '55000', 'C-02: una reserva pasada no se cancela', '%posterior a hoy%'
);

-- C-04: las fechas canceladas quedan libres.
select tests.login('guest2');
select tests.lives(
  $$insert into public.bookings (id, house_id, check_in, check_out, guests)
    values (tests.id('b8'), tests.id('house1'), public.today_madrid() + 10, public.today_madrid() + 13, 1)$$,
  'C-04: tras cancelar b1, sus fechas se pueden reservar'
);
select tests.login('guest1');
select tests.lives(
  $$insert into public.bookings (id, house_id, check_in, check_out, guests)
    values (tests.id('b9'), tests.id('house1'), public.today_madrid() + 13, public.today_madrid() + 15, 1)$$,
  'C-04: tras cancelar b2 (por el host), sus fechas se pueden reservar'
);
select tests.throws(
  $$insert into public.bookings (house_id, check_in, check_out, guests)
    values (tests.id('house1'), public.today_madrid() + 11, public.today_madrid() + 12, 1)$$,
  '23P01', 'R-01: la nueva reserva confirmada vuelve a bloquear esas fechas', '%bookings_no_overlap%'
);

-- =============================================================================
-- reviews: V-01..V-03
-- =============================================================================
-- Preparación: reservas de guest1 que luego "terminan".
--   b5: house1, terminada hace días     b6: house1, sale hoy
--   b7: house2, cancelada y terminada   b4: house2, terminada (de C-02)
select tests.login('guest1');
select tests.lives(
  $$insert into public.bookings (id, house_id, check_in, check_out, guests)
    values
      (tests.id('b5'), tests.id('house1'), public.today_madrid() + 40, public.today_madrid() + 43, 2),
      (tests.id('b6'), tests.id('house1'), public.today_madrid() + 50, public.today_madrid() + 52, 2),
      (tests.id('b7'), tests.id('house2'), public.today_madrid() + 40, public.today_madrid() + 42, 1)$$,
  'preparación: reservas b5, b6 y b7'
);
select tests.lives($$select public.cancel_booking(tests.id('b7'))$$, 'preparación: b7 cancelada');
select tests.logout();
update public.bookings set check_in = public.today_madrid() - 8, check_out = public.today_madrid() - 5
where id = tests.id('b5');
update public.bookings set check_in = public.today_madrid() - 2, check_out = public.today_madrid()
where id = tests.id('b6');
update public.bookings set check_in = public.today_madrid() - 12, check_out = public.today_madrid() - 10
where id = tests.id('b7');

select tests.login('guest1');
select tests.lives(
  $$insert into public.reviews (booking_id, house_id, guest_id, rating, comment)
    values (tests.id('b5'), tests.id('house2'), tests.id('guest2'), 5, 'Precioso')$$,
  'V-01: el guest valora su reserva confirmada y terminada'
);
select tests.ok(
  exists (
    select 1 from public.reviews
    where booking_id = tests.id('b5')
      and house_id = tests.id('house1')
      and guest_id = tests.id('guest1')
  ),
  'V-01: house_id y guest_id salen de la reserva (se ignoran los del cliente)'
);
select tests.lives(
  $$insert into public.reviews (booking_id, rating) values (tests.id('b6'), 4)$$,
  'V-01: se puede valorar el mismo día de salida (check_out = hoy)'
);
select tests.throws(
  $$insert into public.reviews (booking_id, rating) values (tests.id('b9'), 5)$$,
  '42501', 'V-01: no se valora una reserva futura'
);
select tests.throws(
  $$insert into public.reviews (booking_id, rating) values (tests.id('b3'), 5)$$,
  '42501', 'V-01: no se valora una reserva en curso'
);
select tests.throws(
  $$insert into public.reviews (booking_id, rating) values (tests.id('b7'), 5)$$,
  '42501', 'V-01: no se valora una reserva cancelada'
);
select tests.throws(
  $$insert into public.reviews (booking_id, rating) values (tests.id('b5'), 3)$$,
  '23505', 'V-02: una segunda valoración de la misma reserva se rechaza', '%reviews_booking_id_key%'
);
select tests.throws(
  $$insert into public.reviews (booking_id, rating) values (tests.id('b4'), 0)$$,
  '23514', 'V-03: rating 0 se rechaza', '%reviews_rating_range%'
);
select tests.throws(
  $$insert into public.reviews (booking_id, rating) values (tests.id('b4'), 6)$$,
  '23514', 'V-03: rating 6 se rechaza', '%reviews_rating_range%'
);
select tests.throws(
  $$insert into public.reviews (booking_id, rating, comment)
    values (tests.id('b4'), 3, repeat('a', 1001))$$,
  '23514', 'V-03: comentario de 1001 caracteres se rechaza', '%reviews_comment_length%'
);
select tests.lives(
  $$insert into public.reviews (booking_id, rating, comment)
    values (tests.id('b4'), 1, repeat('á', 1000))$$,
  'V-03: comentario de 1000 caracteres y rating 1 se aceptan'
);
select tests.throws(
  $$update public.reviews set rating = 1 where booking_id = tests.id('b5')$$,
  '42501', 'reviews: no se pueden editar'
);
select tests.throws(
  $$delete from public.reviews where booking_id = tests.id('b5')$$,
  '42501', 'reviews: no se pueden borrar'
);

select tests.login('guest2');
select tests.throws(
  $$insert into public.reviews (booking_id, house_id, guest_id, rating)
    values (tests.id('b6'), tests.id('house1'), tests.id('guest2'), 5)$$,
  '42501', 'V-01: un guest no valora la reserva de otro'
);

select tests.login('host1');
select tests.throws(
  $$insert into public.reviews (booking_id, rating) values (tests.id('b6'), 1)$$,
  '42501', 'V-01: el host de la casa no valora reservas'
);

select tests.login('anon');
select tests.throws(
  $$insert into public.reviews (booking_id, rating) values (tests.id('b6'), 1)$$,
  '42501', 'V-01: anon no valora'
);
select tests.ok(
  (select count(*) from public.reviews) = 3,
  'reviews: lectura pública (anon)'
);

select tests.logout();
select tests.ok(
  (select count(*) from public.reviews where booking_id = tests.id('b6')) = 1
  and (select rating from public.reviews where booking_id = tests.id('b5')) = 5,
  'reviews: los intentos rechazados no han dejado rastro'
);

-- =============================================================================
-- "Hoy" se calcula en Europe/Madrid (R-02, C-02, V-01)
-- -----------------------------------------------------------------------------
-- Se fija un timezone de sesión cuya fecha difiere de la de Madrid en este
-- instante: UTC-12 si ya es "ayer" allí, o UTC+14 (Kiritimati) si ya es
-- "mañana". Siempre se cumple uno de los dos. Cada regla se prueba en las dos
-- direcciones (hoy permitido / ayer o mañana rechazado), así que si alguna
-- volviera a usar current_date al menos una comprobación fallaría.
-- =============================================================================
select tests.logout();
create table tests.vars (madrid_today date not null);
insert into tests.vars (madrid_today) values (public.today_madrid());

insert into public.houses (id, host_id, title, province, price_per_night, max_guests, bedrooms)
values (tests.id('house3'), tests.id('host1'), 'Casa del Moncayo', 'Zaragoza', 50, 4, 2);

do $$
begin
  if (now() at time zone 'Etc/GMT+12')::date <> public.today_madrid() then
    perform set_config('timezone', 'Etc/GMT+12', true);
  else
    perform set_config('timezone', 'Pacific/Kiritimati', true);
  end if;
end;
$$;

select tests.ok(
  current_date <> public.today_madrid(),
  'Madrid: la sesión tiene un timezone cuya fecha difiere de la de Madrid'
);
select tests.ok(
  public.today_madrid() = (select madrid_today from tests.vars),
  'Madrid: today_madrid() no cambia con el timezone de la sesión'
);

select tests.login('guest2');
select tests.lives(
  $$insert into public.bookings (id, house_id, check_in, check_out, guests)
    values (tests.id('tz1'), tests.id('house3'), public.today_madrid(), public.today_madrid() + 1, 1)$$,
  'R-02 (Madrid): se acepta entrar hoy según Madrid'
);
select tests.throws(
  $$insert into public.bookings (house_id, check_in, check_out, guests)
    values (tests.id('house3'), public.today_madrid() - 1, public.today_madrid(), 1)$$,
  '23514', 'R-02 (Madrid): se rechaza entrar ayer según Madrid', '%anterior a hoy%'
);

select tests.lives(
  $$insert into public.bookings (id, house_id, check_in, check_out, guests)
    values (tests.id('tz2'), tests.id('house3'), public.today_madrid() + 1, public.today_madrid() + 3, 1)$$,
  'preparación: reserva tz2 con entrada mañana según Madrid'
);
select tests.lives(
  $$select public.cancel_booking(tests.id('tz2'))$$,
  'C-02 (Madrid): se cancela una reserva que entra mañana según Madrid'
);
select tests.throws(
  $$select public.cancel_booking(tests.id('tz1'))$$,
  '55000', 'C-02 (Madrid): no se cancela una reserva que entra hoy según Madrid', '%posterior a hoy%'
);

select tests.lives(
  $$insert into public.bookings (id, house_id, check_in, check_out, guests)
    values (tests.id('tz3'), tests.id('house3'), public.today_madrid() + 20, public.today_madrid() + 22, 1)$$,
  'preparación: reserva tz3'
);
select tests.logout();
update public.bookings
set check_in = public.today_madrid() - 2, check_out = public.today_madrid()
where id = tests.id('tz3');

select tests.login('guest2');
select tests.lives(
  $$insert into public.reviews (booking_id, rating) values (tests.id('tz3'), 5)$$,
  'V-01 (Madrid): se valora una reserva que sale hoy según Madrid'
);
select tests.throws(
  $$insert into public.reviews (booking_id, rating) values (tests.id('tz1'), 5)$$,
  '42501', 'V-01 (Madrid): no se valora una reserva que sale mañana según Madrid'
);

select tests.logout();

-- =============================================================================
-- P-01 · Privacidad de perfiles (T05)
-- -----------------------------------------------------------------------------
-- Estado en este punto: host1 (house1, house3) y host2 (house2) tienen casas;
-- guest1 y guest2 tienen valoraciones. Se añaden host3 (sin casas) y guest3
-- (sin valoraciones), que no deben poder enumerarse.
-- =============================================================================
insert into tests.ids (name, id) values
  ('host3',  '55555555-5555-5555-5555-555555555555'),
  ('guest3', '66666666-6666-6666-6666-666666666666'),
  ('house4', 'a4000000-0000-0000-0000-000000000004');

insert into auth.users (id, email, raw_user_meta_data) values
  (tests.id('host3'),  'host3@test.local',  '{"full_name": "Hilario Host", "role": "host"}'),
  (tests.id('guest3'), 'guest3@test.local', '{"full_name": "Greta Guest",  "role": "guest"}');

-- Estructura
select tests.ok(
  not has_table_privilege('anon', 'public.profiles', 'select')
  and not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'profiles'
      and cmd in ('SELECT', 'ALL')
      and ('anon' = any (roles) or 'public' = any (roles))
  ),
  'P-01: anon no tiene privilegio ni política de lectura sobre profiles'
);
select tests.ok(
  (select array_agg(c.column_name::text order by c.ordinal_position)
   from information_schema.columns c
   where c.table_schema = 'public' and c.table_name = 'profile_names')
  = array['id', 'full_name'],
  'P-01: la vista profile_names solo tiene id y full_name (sin rol)'
);
select tests.ok(
  not exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'v'
      and not ('security_invoker=true' = any (coalesce(c.reloptions, '{}')))
  ),
  'P-01: todas las vistas de public son security_invoker (lint security_definer_view)'
);
select tests.ok(
  (select p.prosecdef and 'search_path=""' = any (coalesce(p.proconfig, '{}'))
   from pg_proc p
   where p.oid = 'private.visible_profile_names()'::regprocedure)
  and not exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'visible_profile_names'
  ),
  'P-01: la función SECURITY DEFINER vive en el esquema private con search_path vacío'
);
select tests.ok(
  not has_schema_privilege('anon', 'private', 'usage')
  and not has_schema_privilege('authenticated', 'private', 'usage')
  and not has_schema_privilege('anon', 'private', 'create')
  and not has_schema_privilege('authenticated', 'private', 'create'),
  'P-01: anon y authenticated no tienen USAGE ni CREATE sobre el esquema private'
);
select tests.ok(
  has_table_privilege('anon', 'public.profile_names', 'select')
  and not has_table_privilege('anon', 'public.profile_names', 'insert')
  and not has_table_privilege('authenticated', 'public.profile_names', 'update')
  and not has_table_privilege('authenticated', 'public.profile_names', 'delete'),
  'P-01: profile_names es de solo lectura para anon y authenticated'
);

-- Visitante
select tests.login('anon');
select tests.throws(
  $$select id, full_name, role from public.profiles$$,
  '42501', 'P-01: anon no lista perfiles'
);
select tests.throws(
  $$select full_name from public.profiles where id = tests.id('host1')$$,
  '42501', 'P-01: anon no lee ni un perfil concreto'
);
select tests.ok(
  (select array_agg(id order by id) from public.profile_names)
  = array[tests.id('host1'), tests.id('host2'), tests.id('guest1'), tests.id('guest2')],
  'P-01: profile_names solo expone anfitriones con casa y autores de valoraciones'
);
select tests.ok(
  not exists (
    select 1 from public.profile_names
    where id in (tests.id('host3'), tests.id('guest3'))
  ),
  'P-01: no se enumera a usuarios sin casa ni valoración'
);
select tests.ok(
  (select pn.full_name
   from public.houses h join public.profile_names pn on pn.id = h.host_id
   where h.id = tests.id('house1')) = 'Hugo Host',
  'P-01: anon obtiene el nombre del anfitrión de una casa'
);
select tests.ok(
  (select pn.full_name
   from public.reviews r join public.profile_names pn on pn.id = r.guest_id
   where r.booking_id = tests.id('b5')) = 'Gema G.',
  'P-01: anon obtiene el nombre del autor de una valoración'
);
-- La vista no es actualizable (sale de una función): Postgres lo rechaza
-- antes incluso de comprobar el privilegio, que tampoco existe (ver arriba).
select tests.throws(
  $$update public.profile_names set full_name = 'X'$$,
  '55000', 'P-01: profile_names no se puede modificar', '%cannot update view%'
);

-- Usuario autenticado sin casas ni valoraciones
select tests.login('guest3');
select tests.ok(
  (select count(*) from public.profiles) = 1
  and (select role from public.profiles where id = auth.uid()) = 'guest'
  and (select full_name from public.profiles where id = auth.uid()) = 'Greta Guest',
  'P-01: un usuario lee su propio perfil completo (con rol)'
);
select tests.ok(
  not exists (select 1 from public.profiles where id <> auth.uid()),
  'P-01: un usuario no lee el perfil (ni el rol) de otros'
);
select tests.ok(
  (select full_name from public.profile_names where id = tests.id('host1')) = 'Hugo Host'
  and not exists (select 1 from public.profile_names where id = tests.id('host3')),
  'P-01: un usuario autenticado ve los mismos nombres públicos que anon'
);
select tests.throws(
  $$select role from public.profile_names$$,
  '42703', 'P-01: profile_names no expone el rol'
);

-- T03 "solo se edita el nombre propio", sin depender de la política de SELECT:
-- un UPDATE con WHERE sobre una fila ajena ya lo bloquea la lectura propia de
-- P-01, pero un UPDATE sin WHERE solo lo frena la política de UPDATE.
select tests.lives(
  $$update public.profiles set full_name = 'Hackeado'$$,
  'profiles: un UPDATE sin WHERE no da error...'
);
select tests.logout();
select tests.ok(
  (select full_name from public.profiles where id = tests.id('guest3')) = 'Hackeado'
  and (select count(*) from public.profiles where full_name = 'Hackeado') = 1
  and (select full_name from public.profiles where id = tests.id('host1')) = 'Hugo Host'
  and (select full_name from public.profiles where id = tests.id('guest1')) = 'Gema G.',
  '...pero solo cambia el perfil propio (la política de UPDATE protege los ajenos)'
);

-- Las políticas de T03 que leen el perfil propio siguen funcionando
select tests.login('host3');
select tests.ok(
  (select role from public.profiles where id = auth.uid()) = 'host',
  'P-01: un host lee su propio rol'
);
select tests.lives(
  $$insert into public.houses (id, title, province, price_per_night, max_guests, bedrooms)
    values (tests.id('house4'), 'Casa del Hayedo', 'Navarra', 90, 4, 2)$$,
  'P-01 + H-01: un host sigue pudiendo crear casas (la política lee su perfil)'
);
select tests.lives(
  $$insert into public.house_photos (house_id, path, position)
    values (tests.id('house4'), tests.id('house4') || '/0.webp', 0)$$,
  'P-01 + H-01: el host sigue pudiendo añadir fotos (la política une con su perfil)'
);

select tests.login('guest3');
select tests.lives(
  $$insert into public.bookings (house_id, check_in, check_out, guests)
    values (tests.id('house4'), public.today_madrid() + 5, public.today_madrid() + 7, 2)$$,
  'P-01 + R-06: un guest sigue pudiendo reservar (la política lee su perfil)'
);
select tests.throws(
  $$insert into public.houses (title, province, price_per_night, max_guests, bedrooms)
    values ('Casa de Greta', 'Soria', 50, 2, 1)$$,
  '42501', 'P-01 + H-01: un guest sigue sin poder crear casas'
);

select tests.login('anon');
select tests.ok(
  exists (select 1 from public.profile_names where id = tests.id('host3'))
  and not exists (select 1 from public.profile_names where id = tests.id('guest3')),
  'P-01: al publicar una casa el host pasa a ser visible; reservar sin valorar no expone al guest'
);

select tests.logout();

rollback;
