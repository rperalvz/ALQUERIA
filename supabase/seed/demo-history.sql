-- =============================================================================
-- Datos de demostración: historial de reservas y valoraciones (T12)
-- -----------------------------------------------------------------------------
-- NO es una migración. Es un script opcional que añade, para los usuarios de
-- prueba del seed, un historial creíble de los últimos ~12 meses:
--
--   * inquilino@alqueria.test (guest) en casas de anfitrion@alqueria.test (host);
--   * 10 reservas pasadas: 6 confirmadas (una cruza de un mes al siguiente) y
--     4 canceladas (2 por el inquilino y 2 por el anfitrión, con cancelled_by y
--     cancelled_at coherentes: antes de la fecha de entrada);
--   * 2 reservas futuras confirmadas, lejos de hoy;
--   * 4 valoraciones en reservas pasadas confirmadas, dejando 2 pasadas
--     confirmadas SIN valoración para poder probar «Valorar» en la app.
--
-- Las fechas son relativas a public.today_madrid(), así que sirve cualquier día.
--
-- CÓMO USARLO
--   1. Antes, el seed (`npm run seed`) debe haber creado los dos usuarios de
--      prueba y las casas del anfitrión (al menos 3).
--   2. Supabase → SQL Editor (rol postgres) → pega este archivo entero → Run.
--   3. Es idempotente: ejecutarlo otra vez no duplica nada (UUIDs fijos; lo que
--      ya existe se salta). Si se ejecuta otro día, lo ya insertado conserva
--      sus fechas originales.
--   4. Si falta un usuario, el rol no es el esperado, el anfitrión tiene menos
--      de 3 casas o una reserva de demostración se solapa con una reserva
--      confirmada real, el script falla con un mensaje claro y NO inserta nada.
--
-- CONSULTA DE COMPROBACIÓN (pégala aparte en el SQL Editor):
--
--   select b.check_in, b.check_out, b.status,
--          case when b.cancelled_by = b.guest_id then 'inquilino'
--               when b.cancelled_by is not null then 'anfitrión' end as cancelada_por,
--          b.total_price, h.title, r.rating, r.comment
--   from public.bookings b
--   join public.houses h on h.id = b.house_id
--   left join public.reviews r on r.booking_id = b.id
--   where b.id::text like 'd0000000-de00-4000-8000-%'
--   order by b.check_in;
--   -- 12 filas (10 pasadas y 2 futuras), 4 con valoración.
--
--   select tgenabled from pg_trigger
--   where tgname = 'bookings_10_check_in_not_past';
--   -- Debe devolver 'O' (trigger de R-02 activo).
--
-- PARA BORRARLOS (opcional; las valoraciones se borran en cascada):
--
--   delete from public.bookings where id::text like 'd0000000-de00-4000-8000-%';
--
-- REGLAS QUE SE SIGUEN APLICANDO
--   * R-01: el EXCLUDE de reservas confirmadas solapadas sigue activo (y antes
--     de insertar se comprueba para dar un mensaje claro).
--   * R-03: el trigger de capacidad sigue activo (huéspedes <= max_guests).
--   * R-04: total_price lo calcula el trigger (no se envía).
--   * FK, CHECK de reservas y V-02/V-03 de valoraciones (UNIQUE y CHECK).
--   * V-01: la política RLS de valoraciones no aplica al rol postgres, así que
--     el script solo inserta valoraciones en reservas confirmadas y ya
--     terminadas (check_out <= hoy), comprobándolo en el propio INSERT.
--
-- POR QUÉ SE DESACTIVA UN TRIGGER (y solo ese)
--   R-02 (check_in >= hoy) lo garantiza el trigger BEFORE INSERT
--   bookings_10_check_in_not_past, que impide crear reservas con fecha pasada,
--   justo lo que necesita un historial. Se desactiva SOLO ese trigger, SOLO
--   dentro de esta transacción, y se vuelve a activar antes del commit:
--     * En Postgres el DDL es transaccional: si algo falla, el rollback deja el
--       trigger activo como estaba.
--     * ALTER TABLE ... DISABLE TRIGGER bloquea la tabla frente a otros INSERT
--       hasta el commit, así que ninguna otra sesión puede colarse una reserva
--       pasada mientras está desactivado.
--     * Al final se comprueba que vuelve a estar activo; si no, se aborta todo.
--   No se usa session_replication_role (desactivaría TODOS los triggers, R-03 y
--   R-04 incluidos) ni el truco de insertar en el futuro y mover las fechas
--   (podría chocar con reservas futuras reales y desordenar created_at).
-- =============================================================================

begin;

do $demo$
declare
  c_guest_email constant text := 'inquilino@alqueria.test';
  c_host_email  constant text := 'anfitrion@alqueria.test';
  v_today  date := public.today_madrid();
  v_guest  uuid;
  v_host   uuid;
  v_role   text;
  v_houses uuid[];
  v_house  uuid;
  v_max    integer;
  v_cross  date;
  v_inserted_bookings integer := 0;
  v_inserted_reviews  integer := 0;
  v_count  integer;
  r        record;
begin
  -- ---------------------------------------------------------------------------
  -- Usuarios y casas
  -- ---------------------------------------------------------------------------
  select u.id into v_guest from auth.users u where lower(u.email) = c_guest_email;
  if v_guest is null then
    raise exception using
      errcode = 'P0002',
      message = format('Datos de demostración: no existe el usuario %s.', c_guest_email),
      hint = 'Ejecuta antes el seed (npm run seed) para crear los usuarios de prueba.';
  end if;
  select u.id into v_host from auth.users u where lower(u.email) = c_host_email;
  if v_host is null then
    raise exception using
      errcode = 'P0002',
      message = format('Datos de demostración: no existe el usuario %s.', c_host_email),
      hint = 'Ejecuta antes el seed (npm run seed) para crear los usuarios de prueba.';
  end if;

  select p.role into v_role from public.profiles p where p.id = v_guest;
  if v_role is distinct from 'guest' then
    raise exception using
      errcode = '22023',
      message = format('Datos de demostración: %s debe tener rol guest (tiene %s).',
                       c_guest_email, coalesce(v_role, 'ninguno'));
  end if;
  select p.role into v_role from public.profiles p where p.id = v_host;
  if v_role is distinct from 'host' then
    raise exception using
      errcode = '22023',
      message = format('Datos de demostración: %s debe tener rol host (tiene %s).',
                       c_host_email, coalesce(v_role, 'ninguno'));
  end if;

  -- Las 3 primeras casas del anfitrión (orden estable: las del seed).
  select array_agg(h.id order by h.created_at, h.id) into v_houses
  from (
    select id, created_at from public.houses
    where host_id = v_host
    order by created_at, id
    limit 3
  ) h;
  if coalesce(array_length(v_houses, 1), 0) < 3 then
    raise exception using
      errcode = 'P0002',
      message = format('Datos de demostración: %s necesita al menos 3 casas (tiene %s).',
                       c_host_email, coalesce(array_length(v_houses, 1), 0)),
      hint = 'Ejecuta antes el seed (npm run seed) para crear las casas.';
  end if;

  -- Una estancia que cruza de un mes al siguiente: entra el penúltimo día del
  -- mes de hace ~5 meses y sale el día 3 del mes siguiente.
  v_cross := (date_trunc('month', v_today - 150) + interval '1 month')::date - 2;

  -- R-02: ver la explicación en la cabecera. Solo este trigger y solo aquí.
  alter table public.bookings disable trigger bookings_10_check_in_not_past;

  -- ---------------------------------------------------------------------------
  -- Reservas (UUIDs fijos → idempotente)
  --   house_idx: índice en v_houses · cancelled_by: null, 'guest' o 'host'
  -- Fechas de creación y cancelación coherentes (hora de Madrid):
  --   pasadas: creada 30 días antes de la entrada; cancelada 7 días antes.
  --   futuras: creada hace 5 días.
  -- ---------------------------------------------------------------------------
  for r in
    select t.id, t.house_idx, t.check_in, t.check_out, t.cancelled_by,
           case
             when t.check_in > v_today then ((v_today - 5) + time '12:00') at time zone 'Europe/Madrid'
             else ((t.check_in - 30) + time '12:00') at time zone 'Europe/Madrid'
           end as created_at,
           case
             when t.cancelled_by is null then null
             else ((t.check_in - 7) + time '10:30') at time zone 'Europe/Madrid'
           end as cancelled_at
    from (values
      -- Pasadas confirmadas (01, 02, 04 y 07 se valoran; 06 y 08 quedan sin valorar).
      ('d0000000-de00-4000-8000-000000000001'::uuid, 1, v_today - 340, v_today - 336, null::text),
      ('d0000000-de00-4000-8000-000000000002'::uuid, 2, v_today - 290, v_today - 287, null),
      ('d0000000-de00-4000-8000-000000000004'::uuid, 2, v_cross,       v_cross + 4,   null),
      ('d0000000-de00-4000-8000-000000000006'::uuid, 1, v_today - 80,  v_today - 76,  null),
      ('d0000000-de00-4000-8000-000000000007'::uuid, 3, v_today - 45,  v_today - 42,  null),
      ('d0000000-de00-4000-8000-000000000008'::uuid, 2, v_today - 20,  v_today - 17,  null),
      -- Pasadas canceladas (antes de la fecha de entrada).
      ('d0000000-de00-4000-8000-000000000003'::uuid, 3, v_today - 250, v_today - 246, 'guest'),
      ('d0000000-de00-4000-8000-000000000010'::uuid, 1, v_today - 200, v_today - 197, 'guest'),
      ('d0000000-de00-4000-8000-000000000005'::uuid, 3, v_today - 120, v_today - 117, 'host'),
      ('d0000000-de00-4000-8000-000000000009'::uuid, 3, v_today - 60,  v_today - 58,  'host'),
      -- Futuras confirmadas, lejos de hoy.
      ('d0000000-de00-4000-8000-000000000011'::uuid, 1, v_today + 150, v_today + 154, null),
      ('d0000000-de00-4000-8000-000000000012'::uuid, 3, v_today + 220, v_today + 223, null)
    ) as t (id, house_idx, check_in, check_out, cancelled_by)
    order by t.check_in
  loop
    -- Idempotencia: lo que ya existe se salta.
    continue when exists (select 1 from public.bookings b where b.id = r.id);

    v_house := v_houses[r.house_idx];

    -- R-01 (mensaje claro; el EXCLUDE lo garantiza igualmente).
    if r.cancelled_by is null and exists (
      select 1 from public.bookings b
      where b.house_id = v_house
        and b.status = 'confirmed'
        and daterange(b.check_in, b.check_out, '[)') && daterange(r.check_in, r.check_out, '[)')
    ) then
      raise exception using
        errcode = '23P01',
        message = format(
          'Datos de demostración: la reserva %s (del %s al %s) se solapa con una reserva confirmada existente en la casa %s. No se ha insertado nada.',
          r.id, r.check_in, r.check_out, v_house),
        hint = 'Cancela o mueve esa reserva, o cambia las fechas del script.';
    end if;

    -- R-03: nunca más huéspedes que la capacidad de la casa.
    select h.max_guests into v_max from public.houses h where h.id = v_house;

    -- R-04: sin total_price (lo calcula bookings_30_compute_total_price).
    insert into public.bookings
      (id, house_id, guest_id, check_in, check_out, guests, status, cancelled_by, cancelled_at, created_at)
    values (
      r.id, v_house, v_guest, r.check_in, r.check_out, least(2, v_max),
      case when r.cancelled_by is null then 'confirmed' else 'cancelled' end,
      case r.cancelled_by when 'guest' then v_guest when 'host' then v_host end,
      r.cancelled_at,
      r.created_at
    )
    on conflict (id) do nothing;

    get diagnostics v_count = row_count;
    v_inserted_bookings := v_inserted_bookings + v_count;
  end loop;

  alter table public.bookings enable trigger bookings_10_check_in_not_past;

  -- ---------------------------------------------------------------------------
  -- Valoraciones (UUIDs fijos). Solo sobre reservas de demostración propias,
  -- confirmadas y terminadas (V-01; la RLS no aplica a postgres). house_id y
  -- guest_id los rellena el trigger reviews_10_fill_from_booking.
  -- ---------------------------------------------------------------------------
  insert into public.reviews (id, booking_id, rating, comment, created_at)
  select v.id, v.booking_id, v.rating, v.comment,
         ((b.check_out + 2) + time '18:00') at time zone 'Europe/Madrid'
  from (values
    ('d0000000-de00-4000-8000-100000000001'::uuid, 'd0000000-de00-4000-8000-000000000001'::uuid, 5,
     'Una casa preciosa y muy bien cuidada. El anfitrión nos lo puso todo muy fácil. Volveremos.'),
    ('d0000000-de00-4000-8000-100000000002'::uuid, 'd0000000-de00-4000-8000-000000000002'::uuid, 4,
     'Muy tranquila y con unas vistas estupendas. La cocina podría estar algo mejor equipada.'),
    ('d0000000-de00-4000-8000-100000000004'::uuid, 'd0000000-de00-4000-8000-000000000004'::uuid, 3,
     'Bien situada, aunque las camas eran algo incómodas.'),
    ('d0000000-de00-4000-8000-100000000007'::uuid, 'd0000000-de00-4000-8000-000000000007'::uuid, 5,
     '')
  ) as v (id, booking_id, rating, comment)
  join public.bookings b on b.id = v.booking_id
  where b.guest_id = v_guest
    and b.status = 'confirmed'
    and b.check_out <= v_today
  on conflict do nothing;

  get diagnostics v_inserted_reviews = row_count;

  -- El trigger de R-02 debe quedar activo; si no, se deshace todo.
  if not exists (
    select 1 from pg_catalog.pg_trigger t
    where t.tgrelid = 'public.bookings'::regclass
      and t.tgname = 'bookings_10_check_in_not_past'
      and t.tgenabled = 'O'
  ) then
    raise exception 'Datos de demostración: el trigger bookings_10_check_in_not_past no ha quedado activo.';
  end if;

  raise notice 'Datos de demostración: % reservas y % valoraciones nuevas (lo que ya existía se ha saltado).',
    v_inserted_bookings, v_inserted_reviews;
end;
$demo$;

commit;
