-- =============================================================================
-- T06 — Catálogo: casas no disponibles entre dos fechas
-- -----------------------------------------------------------------------------
-- El filtro de disponibilidad del catálogo (SPEC sección 5) tiene que excluir
-- las casas con reservas `confirmed` solapadas con el rango pedido. Pero un
-- visitante (anon) no puede leer public.bookings (solo las ven el inquilino y
-- el anfitrión implicados), así que la consulta no puede hacerse desde la app
-- con la sesión del usuario.
--
-- Solución (mismo patrón que P-01):
--   * private.unavailable_house_ids(check_in, check_out): SECURITY DEFINER, lee
--     bookings saltándose RLS pero SOLO devuelve ids de casas. No expone
--     guest_id, fechas, precios ni cuántas reservas hay.
--   * public.unavailable_house_ids(check_in, check_out): wrapper que PostgREST
--     puede llamar como RPC. Es SECURITY INVOKER con cuerpo SQL estándar
--     (BEGIN ATOMIC): la referencia a la función privada se resuelve al crearla
--     (por OID), así que anon y authenticated no necesitan USAGE sobre el
--     esquema `private`; solo EXECUTE sobre las dos funciones.
--
-- Criterio de solape (el mismo que R-01 / C-04): rangos semiabiertos
-- daterange(check_in, check_out, '[)') y solo reservas `confirmed`. Por tanto:
--   * el día de check_out de una reserva existente SÍ queda libre como
--     check_in de otra;
--   * una reserva `cancelled` no bloquea las fechas.
-- Un rango inválido (alguna fecha nula o check_out <= check_in) no bloquea
-- ninguna casa: devuelve 0 filas en lugar de un error de rango.
--
-- Aplicar en el SQL Editor de Supabase pegando el archivo entero.
-- =============================================================================

begin;

-- El esquema `private` lo crea la migración de P-01; por si se aplica suelta.
create schema if not exists private;
revoke all on schema private from public;

-- -----------------------------------------------------------------------------
-- 1. Función privada (SECURITY DEFINER)
-- -----------------------------------------------------------------------------
create or replace function private.unavailable_house_ids(p_check_in date, p_check_out date)
returns setof uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_check_in is null or p_check_out is null or p_check_out <= p_check_in then
    return;
  end if;

  return query
    select distinct b.house_id
    from public.bookings b
    where b.status = 'confirmed'
      and pg_catalog.daterange(b.check_in, b.check_out, '[)')
          operator(pg_catalog.&&) pg_catalog.daterange(p_check_in, p_check_out, '[)');
end;
$$;

comment on function private.unavailable_house_ids(date, date) is
  'T06: ids de las casas con una reserva confirmada que solapa [check_in, check_out). Solo ids.';

revoke all on function private.unavailable_house_ids(date, date) from public;
grant execute on function private.unavailable_house_ids(date, date) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2. Wrapper público (RPC)
-- -----------------------------------------------------------------------------
create or replace function public.unavailable_house_ids(p_check_in date, p_check_out date)
returns setof uuid
language sql
stable
set search_path = ''
begin atomic
  select private.unavailable_house_ids(p_check_in, p_check_out);
end;

comment on function public.unavailable_house_ids(date, date) is
  'T06: ids de las casas NO disponibles entre dos fechas (check_out exclusivo). No expone datos de reservas.';

-- Supabase concede EXECUTE a todos los roles por defecto: solo los que lo usan.
revoke all on function public.unavailable_house_ids(date, date) from public;
revoke all on function public.unavailable_house_ids(date, date) from anon, authenticated, service_role;
grant execute on function public.unavailable_house_ids(date, date) to anon, authenticated;

commit;
