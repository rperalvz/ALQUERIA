-- =============================================================================
-- T03 · 2/4 — Funciones y triggers
-- -----------------------------------------------------------------------------
--   * today_madrid()    → "hoy" de todas las reglas de fechas (Europe/Madrid).
--   * handle_new_user   → crea el perfil al registrarse (rol obligatorio).
--   * bookings_10_..    → R-02: check_in >= hoy.
--   * bookings_20_..    → R-03: 1 <= guests <= houses.max_guests.
--   * bookings_30_..    → R-04: total_price calculado en el servidor.
--   * reviews_10_..     → house_id y guest_id salen de la reserva.
--   * cancel_booking()  → C-01, C-02, C-03 (y C-04 por el WHERE de R-01).
--
-- Todas las funciones usan `set search_path = ''` y nombres cualificados.
-- Los triggers de una tabla se disparan por orden alfabético de nombre: el
-- prefijo numérico fija ese orden.
--
-- Aplicar en el SQL Editor de Supabase pegando el archivo entero.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- "Hoy" en Europe/Madrid
-- -----------------------------------------------------------------------------
-- Las reglas de fechas (R-02, C-02, V-01) usan el día de Madrid, no el de la
-- zona horaria de la sesión (UTC en Supabase, y PostgREST o cualquier cliente
-- podría fijar otra). Por eso no se usa current_date en ninguna regla.
-- STABLE: dentro de una transacción devuelve siempre el mismo valor (now() es
-- la hora de inicio de la transacción).
create or replace function public.today_madrid()
returns date
language sql
stable
set search_path = ''
as $$
  select (pg_catalog.now() at time zone 'Europe/Madrid')::date
$$;

comment on function public.today_madrid() is
  'Fecha actual en Europe/Madrid, independiente del timezone de la sesión.';

-- Se evalúa dentro de políticas RLS con los permisos del usuario.
grant execute on function public.today_madrid() to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Perfiles: alta automática al registrarse
-- -----------------------------------------------------------------------------
-- SECURITY DEFINER porque quien inserta en auth.users es el servicio de Auth,
-- que no tiene permisos sobre public.profiles. Un rol ausente o inválido aborta
-- el registro completo (la fila de auth.users tampoco se crea).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role      text := new.raw_user_meta_data ->> 'role';
  v_full_name text := pg_catalog.btrim(coalesce(new.raw_user_meta_data ->> 'full_name', ''));
begin
  if v_role is null or v_role not in ('host', 'guest') then
    raise exception using
      errcode = '22023',
      message = pg_catalog.format(
        'Registro rechazado: el rol es obligatorio y debe ser "host" o "guest" (recibido: %s)',
        coalesce(pg_catalog.quote_literal(v_role), 'ninguno')
      ),
      hint = 'Envía raw_user_meta_data.role = ''host'' o ''guest'' al registrarte.';
  end if;

  if v_full_name = '' then
    raise exception using
      errcode = '22023',
      message = 'Registro rechazado: el nombre completo (full_name) es obligatorio',
      hint = 'Envía raw_user_meta_data.full_name al registrarte.';
  end if;

  insert into public.profiles (id, full_name, role)
  values (new.id, v_full_name, v_role);

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- Reservas · R-02: la fecha de entrada no puede ser anterior a hoy
-- -----------------------------------------------------------------------------
-- No es un CHECK a propósito: "hoy" (public.today_madrid()) no es inmutable,
-- así que un CHECK con él rompería dumps y restauraciones de reservas antiguas.
-- Solo se valida al crear la reserva (BEFORE INSERT).
create or replace function public.bookings_check_in_not_past()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.check_in < public.today_madrid() then
    raise exception using
      errcode = '23514',
      message = 'La fecha de entrada no puede ser anterior a hoy';
  end if;
  return new;
end;
$$;

create trigger bookings_10_check_in_not_past
  before insert on public.bookings
  for each row execute function public.bookings_check_in_not_past();

-- -----------------------------------------------------------------------------
-- Reservas · R-03: número de huéspedes dentro de la capacidad de la casa
-- -----------------------------------------------------------------------------
create or replace function public.bookings_check_guests()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_max_guests integer;
begin
  select h.max_guests into v_max_guests
  from public.houses h
  where h.id = new.house_id;

  if not found then
    raise exception using errcode = '23503', message = 'La casa no existe';
  end if;

  if new.guests is null or new.guests < 1 or new.guests > v_max_guests then
    raise exception using
      errcode = '23514',
      message = pg_catalog.format(
        'El número de huéspedes debe estar entre 1 y %s para esta casa',
        v_max_guests
      );
  end if;

  return new;
end;
$$;

create trigger bookings_20_guests_within_capacity
  before insert on public.bookings
  for each row execute function public.bookings_check_guests();

-- -----------------------------------------------------------------------------
-- Reservas · R-04: precio total = noches × precio por noche
-- -----------------------------------------------------------------------------
-- Se ignora cualquier total_price que envíe el cliente.
create or replace function public.bookings_compute_total_price()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_price numeric(10, 2);
begin
  select h.price_per_night into v_price
  from public.houses h
  where h.id = new.house_id;

  if not found then
    raise exception using errcode = '23503', message = 'La casa no existe';
  end if;

  new.total_price := (new.check_out - new.check_in) * v_price;
  return new;
end;
$$;

create trigger bookings_30_compute_total_price
  before insert on public.bookings
  for each row execute function public.bookings_compute_total_price();

-- -----------------------------------------------------------------------------
-- Valoraciones: house_id y guest_id se copian de la reserva
-- -----------------------------------------------------------------------------
-- SECURITY INVOKER: la reserva se lee con los permisos del usuario. Si no la ve
-- (no es suya), no se rellena nada y la política RLS de INSERT (V-01) rechaza
-- la fila. La FK compuesta reviews_booking_fkey lo garantiza en cualquier caso.
create or replace function public.reviews_fill_from_booking()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_house_id uuid;
  v_guest_id uuid;
begin
  select b.house_id, b.guest_id into v_house_id, v_guest_id
  from public.bookings b
  where b.id = new.booking_id;

  if found then
    new.house_id := v_house_id;
    new.guest_id := v_guest_id;
  end if;

  return new;
end;
$$;

create trigger reviews_10_fill_from_booking
  before insert on public.reviews
  for each row execute function public.reviews_fill_from_booking();

-- Las funciones de trigger no se llaman directamente: fuera permisos de ejecución.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.bookings_check_in_not_past() from public, anon, authenticated;
revoke execute on function public.bookings_check_guests() from public, anon, authenticated;
revoke execute on function public.bookings_compute_total_price() from public, anon, authenticated;
revoke execute on function public.reviews_fill_from_booking() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- cancel_booking(booking_id): única vía para modificar una reserva (C-05)
-- -----------------------------------------------------------------------------
-- Errores (mensajes pensados para mostrarse al usuario):
--   28000 'Debes iniciar sesión para cancelar una reserva'
--   P0002 'La reserva no existe'
--   42501 'No tienes permiso para cancelar esta reserva'                 (C-01)
--   55000 'La reserva ya está cancelada'                                 (C-02)
--   55000 'Solo se pueden cancelar reservas cuya fecha de entrada sea
--          posterior a hoy'                                              (C-02)
-- "Hoy" es public.today_madrid().
create or replace function public.cancel_booking(booking_id uuid)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := auth.uid();
  v_booking  public.bookings;
  v_host_id  uuid;
begin
  if v_uid is null then
    raise exception using
      errcode = '28000',
      message = 'Debes iniciar sesión para cancelar una reserva';
  end if;

  -- FOR UPDATE: evita dos cancelaciones concurrentes de la misma reserva.
  select b.* into v_booking
  from public.bookings b
  where b.id = cancel_booking.booking_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'La reserva no existe';
  end if;

  select h.host_id into v_host_id
  from public.houses h
  where h.id = v_booking.house_id;

  -- C-01: solo el inquilino de la reserva o el anfitrión de la casa.
  if v_uid <> v_booking.guest_id and v_uid is distinct from v_host_id then
    raise exception using
      errcode = '42501',
      message = 'No tienes permiso para cancelar esta reserva';
  end if;

  -- C-02: solo reservas confirmadas que aún no han empezado.
  if v_booking.status <> 'confirmed' then
    raise exception using
      errcode = '55000',
      message = 'La reserva ya está cancelada';
  end if;

  if v_booking.check_in <= public.today_madrid() then
    raise exception using
      errcode = '55000',
      message = 'Solo se pueden cancelar reservas cuya fecha de entrada sea posterior a hoy';
  end if;

  -- C-03: no se borra; se marca como cancelada y se guarda quién y cuándo.
  -- C-04: al salir de status = 'confirmed' deja de contar en bookings_no_overlap.
  update public.bookings b
  set status       = 'cancelled',
      cancelled_by = v_uid,
      cancelled_at = now()
  where b.id = v_booking.id
  returning b.* into v_booking;

  return v_booking;
end;
$$;

comment on function public.cancel_booking(uuid) is
  'Cancela una reserva (C-01..C-04). Solo la puede llamar un usuario autenticado.';

revoke execute on function public.cancel_booking(uuid) from public, anon;
grant execute on function public.cancel_booking(uuid) to authenticated;

commit;
