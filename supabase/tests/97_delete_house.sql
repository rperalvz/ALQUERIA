-- =============================================================================
-- Tests de eliminar casa (T18, H-03). SOLO PARA TESTS LOCALES.
-- -----------------------------------------------------------------------------
-- Se ejecuta con supabase/tests/run.sh después de los stubs y las migraciones.
-- Todo ocurre dentro de una transacción que se deshace al final.
--
-- /anfitrion/casas/[id]/eliminar (src/lib/houses/delete.ts) no tiene migración:
-- H-03 lo garantizan la política «houses: el host propietario borra sus casas»
-- y `bookings.house_id ON DELETE RESTRICT` (sin política de DELETE en bookings,
-- C-05). Se prueba con el DELETE exacto de la app (filtrado por id y host_id,
-- con RETURNING id):
--   1. El dueño borra una casa sin reservas; sus filas de fotos caen en cascada
--      y las demás casas (y sus fotos) no se tocan.
--   2. Con una reserva confirmada o cancelada no se puede borrar (23503, que la
--      app traduce al mensaje de reservas) y todo sigue intacto; el host ve la
--      reserva por RLS (la comprobación previa de la app).
--   3. Otro host, un guest y anon no borran (0 filas, o 42501 para anon).
--   4. El orden de la app con Storage: los objetos de la casa los borra su dueño
--      mientras la casa existe; una vez borrada la casa ya no se pueden borrar
--      con la sesión del usuario (por eso la app los borra antes).
-- (Las valoraciones también caen en cascada, pero solo existen con una reserva,
-- y una casa con reservas no se borra: no hay caso que probar.)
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

-- Filas que afecta un UPDATE o DELETE (la RLS no da error con una casa ajena: 0 filas).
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

-- Casas: dos de host1 (libre y reservada), una libre más y una de host2.
select tests.login('host1');
with created as (
  insert into public.houses
    (title, description, province, price_per_night, max_guests, bedrooms, pets_allowed, has_pool, has_wifi)
  values
    ('Casa libre', 'Sin reservas', 'Teruel', 100, 4, 2, false, false, true),
    ('Casa con reserva', 'Reservada', 'Teruel', 100, 4, 2, false, false, true),
    ('Casa con cancelada', 'Solo una cancelada', 'Teruel', 100, 4, 2, false, false, true),
    ('Casa en carrera', 'Otra libre', 'Teruel', 100, 4, 2, false, false, true)
  returning id, title
)
insert into tests.houses (name, id)
select case title
         when 'Casa libre' then 'libre'
         when 'Casa con reserva' then 'reservada'
         when 'Casa con cancelada' then 'cancelada'
         else 'otra' end, id
from created;
select tests.login('host2');
with created as (
  insert into public.houses
    (title, description, province, price_per_night, max_guests, bedrooms, pets_allowed, has_pool, has_wifi)
  values ('Casa ajena', 'De Helena', 'Girona', 90, 3, 1, false, false, false)
  returning id
)
insert into tests.houses (name, id) select 'ajena', id from created;
select tests.logout();

-- Fotos (filas y objetos) de la casa libre, de la reservada y de la ajena.
insert into public.house_photos (house_id, path, position) values
  (tests.house('libre'),     tests.house('libre')::text     || '/11111111-1111-4111-8111-111111111111.webp', 0),
  (tests.house('libre'),     tests.house('libre')::text     || '/1.webp', 1),
  (tests.house('reservada'), tests.house('reservada')::text || '/22222222-2222-4222-8222-222222222222.webp', 0),
  (tests.house('ajena'),     tests.house('ajena')::text     || '/33333333-3333-4333-8333-333333333333.webp', 0);
insert into storage.objects (bucket_id, name)
select 'house-photos', path from public.house_photos;

-- Reservas: confirmada en «reservada», cancelada en «cancelada».
create table tests.bookings (name text primary key, id uuid not null unique);
grant select, insert on tests.bookings to public;

select tests.login('guest1');
with created as (
  insert into public.bookings (house_id, check_in, check_out, guests)
  values (tests.house('reservada'), public.today_madrid() + 10, public.today_madrid() + 12, 2)
  returning id
)
insert into tests.bookings (name, id) select 'confirmada', id from created;
with created as (
  insert into public.bookings (house_id, check_in, check_out, guests)
  values (tests.house('cancelada'), public.today_madrid() + 10, public.today_madrid() + 12, 2)
  returning id
)
insert into tests.bookings (name, id) select 'cancelada', id from created;
select public.cancel_booking((select id from tests.bookings where name = 'cancelada'));
select tests.logout();

-- -----------------------------------------------------------------------------
-- 1. Comprobación previa de la app: el host ve las reservas de sus casas
-- -----------------------------------------------------------------------------
select tests.login('host1');
select tests.ok(
  (select count(*) from public.bookings where house_id = tests.house('libre')) = 0,
  'H-03: el host no ve reservas en la casa libre (la app permite eliminar)'
);
select tests.ok(
  (select count(*) from public.bookings where house_id = tests.house('reservada')) = 1
    and (select count(*) from public.bookings where house_id = tests.house('cancelada')) = 1
    and (select status from public.bookings where house_id = tests.house('cancelada')) = 'cancelled',
  'H-03: el host ve las reservas de sus casas, también la cancelada (la app no permite eliminar)'
);

-- -----------------------------------------------------------------------------
-- 2. Otro host, un guest y anon no borran casas ajenas
-- -----------------------------------------------------------------------------
select tests.login('host2');
select tests.ok(
  tests.affected(format($$delete from public.houses where id = %L and host_id = %L$$,
    tests.house('libre'), tests.id('host2'))) = 0
  and tests.affected(format($$delete from public.houses where id = %L$$, tests.house('libre'))) = 0,
  'H-03: otro host no borra la casa de host1 (0 filas, la app lo muestra como «no encontrada»)'
);
select tests.login('guest1');
select tests.ok(
  tests.affected(format($$delete from public.houses where id = %L$$, tests.house('libre'))) = 0
  and tests.affected(format($$delete from public.houses where id = %L$$, tests.house('ajena'))) = 0,
  'H-03: un guest no borra ninguna casa (0 filas)'
);
select tests.login('anon');
select tests.throws(
  format($$delete from public.houses where id = %L$$, tests.house('libre')),
  '42501', 'H-03: anon no tiene privilegio de DELETE (42501)'
);
select tests.logout();
select tests.ok(
  (select count(*) from public.houses) = 5 and (select count(*) from public.house_photos) = 4,
  'H-03: ningún intento ajeno borró casas ni fotos'
);

-- -----------------------------------------------------------------------------
-- 3. Con reservas (confirmada o cancelada) no se puede borrar
-- -----------------------------------------------------------------------------
select tests.login('host1');
select tests.throws(
  format($$delete from public.houses where id = %L and host_id = %L$$,
    tests.house('reservada'), tests.id('host1')),
  '23503', 'H-03: el dueño no borra una casa con una reserva confirmada (23503)',
  '%bookings%'
);
select tests.throws(
  format($$delete from public.houses where id = %L and host_id = %L$$,
    tests.house('cancelada'), tests.id('host1')),
  '23503', 'H-03: ni una casa cuya única reserva está cancelada (23503)',
  '%bookings%'
);
select tests.logout();
select tests.ok(
  (select count(*) from public.houses) = 5
    and (select count(*) from public.bookings) = 2
    and (select count(*) from public.house_photos where house_id = tests.house('reservada')) = 1,
  'H-03: la casa reservada, sus fotos y las reservas siguen intactas'
);

-- Un host tampoco puede borrar reservas para vaciar la casa (C-05).
select tests.login('host1');
select tests.throws(
  format($$delete from public.bookings where house_id = %L$$, tests.house('cancelada')),
  '42501', 'C-05: el host no tiene privilegio para borrar reservas'
);
select tests.logout();

-- -----------------------------------------------------------------------------
-- 4. El dueño borra una casa sin reservas (y sus fotos caen en cascada)
-- -----------------------------------------------------------------------------
-- Orden de la app: primero los objetos de Storage (la casa aún es suya)...
select tests.login('host1');
select tests.ok(
  tests.affected(format(
    $$delete from storage.objects where bucket_id = 'house-photos' and name = any (
        select path from public.house_photos where house_id = %L)$$,
    tests.house('libre')
  )) = 2,
  'el dueño borra los objetos de Storage de su casa mientras la casa existe (incluido el <n>.webp del seed)'
);
-- ... y después la casa.
select tests.ok(
  tests.affected(format($$delete from public.houses where id = %L and host_id = %L$$,
    tests.house('libre'), tests.id('host1'))) = 1,
  'H-03: el dueño borra una casa sin reservas (el DELETE de la app, 1 fila)'
);
select tests.logout();
select tests.ok(
  not exists (select 1 from public.houses where id = tests.house('libre'))
    and not exists (select 1 from public.house_photos where house_id = tests.house('libre')),
  'H-03: la casa desaparece y sus filas de fotos caen en cascada'
);
select tests.ok(
  (select count(*) from public.houses) = 4
    and (select count(*) from public.house_photos) = 2
    and (select count(*) from storage.objects) = 2
    and (select count(*) from public.bookings) = 2,
  'H-03: las demás casas, fotos, objetos y reservas siguen intactos'
);

-- -----------------------------------------------------------------------------
-- 5. Por qué los objetos se borran ANTES que la casa
-- -----------------------------------------------------------------------------
-- La política de DELETE de storage.objects comprueba contra houses que la
-- carpeta es de una casa propia: con la casa ya borrada, el dueño no puede
-- limpiar sus objetos con su sesión (quedarían huérfanos).
insert into storage.objects (bucket_id, name) values
  ('house-photos', tests.house('otra')::text || '/44444444-4444-4444-8444-444444444444.webp');
select tests.login('host1');
select tests.ok(
  tests.affected(format($$delete from public.houses where id = %L$$, tests.house('otra'))) = 1,
  'se borra una casa libre sin haber borrado antes sus objetos'
);
select tests.ok(
  tests.affected(format(
    $$delete from storage.objects where bucket_id = 'house-photos' and name like %L$$,
    tests.house('otra')::text || '/%'
  )) = 0,
  'con la casa ya borrada, el dueño ya no puede borrar sus objetos (de ahí el orden de la app)'
);
select tests.logout();

rollback;
