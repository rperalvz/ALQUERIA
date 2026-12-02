-- =============================================================================
-- T10 — P-01 ampliada: el anfitrión ve el nombre de los inquilinos de sus casas
-- -----------------------------------------------------------------------------
-- El panel del anfitrión muestra, en cada reserva de sus casas, el nombre del
-- inquilino. Hasta ahora public.profile_names (ver
-- 20261202130000_profiles_privacy.sql) solo exponía a los anfitriones con casa
-- y a los autores de valoraciones, así que ese nombre no era legible.
--
-- Con esta migración private.visible_profile_names() devuelve además, SOLO a
-- quien la consulta siendo anfitrión, el id y el nombre de los inquilinos con
-- alguna reserva (confirmada o cancelada) en una casa suya:
--
--     exists (reserva b de la casa h  where b.guest_id = p.id
--                                       and h.host_id  = auth.uid())
--
-- Nadie más gana visibilidad:
--   * anon: auth.uid() es null → la condición nueva nunca se cumple.
--   * un guest: no tiene casas (H-01), así que no ve a otros inquilinos.
--   * un anfitrión: solo los inquilinos de reservas de SUS casas, nunca los de
--     casas ajenas.
-- Sigue sin exponerse el rol ni el email (solo id y full_name).
--
-- Por qué ampliar la función existente y no crear otra vista o función:
--   * La app ya lee los nombres de public.profile_names con `.in("id", ids)`
--     (T06/T07); el panel reutiliza exactamente esa lectura, sin superficie
--     nueva en la API (ni vistas, ni RPC, ni GRANT nuevos).
--   * La firma (returns table (id uuid, full_name text)) no cambia, así que
--     `create or replace function` funciona aunque la vista dependa de ella, y
--     la vista no hay que tocarla. Re-ejecutable.
--   * auth.uid() lee el JWT de la petición (request.jwt.claims), no el rol de
--     Postgres: dentro de una función SECURITY DEFINER sigue siendo el usuario
--     que consulta la vista security_invoker.
--
-- Linter de Supabase: no debería aparecer ningún aviso nuevo.
--   * La función sigue en `private` (no expuesto, sin USAGE para anon ni
--     authenticated), SECURITY DEFINER con `set search_path = ''` y nombres
--     cualificados (function_search_path_mutable, *_security_definer_function_
--     executable solo miran esquemas expuestos).
--   * public.profile_names sigue siendo security_invoker (security_definer_view).
--   * auth.uid() va dentro de un subselect `(select auth.uid())`, evaluado una
--     sola vez por consulta (patrón recomendado para auth_rls_initplan).
--
-- Aplicar en el SQL Editor de Supabase pegando el archivo entero (requiere
-- antes 20261202130000_profiles_privacy.sql).
-- =============================================================================

begin;

create or replace function private.visible_profile_names()
returns table (id uuid, full_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.full_name
  from public.profiles p
  where exists (select 1 from public.houses h where h.host_id = p.id)
     or exists (select 1 from public.reviews r where r.guest_id = p.id)
     or exists (
       select 1
       from public.bookings b
       join public.houses h on h.id = b.house_id
       where b.guest_id = p.id
         and h.host_id = (select auth.uid())
     )
$$;

comment on function private.visible_profile_names() is
  'P-01: id y nombre de los anfitriones con alguna casa, de los autores de alguna valoración y, solo para el anfitrión que consulta, de los inquilinos con reservas en sus casas. Sin rol.';

-- `create or replace` conserva los privilegios; se repiten para dejar el
-- estado explícito aunque se aplique sobre una base distinta.
revoke all on function private.visible_profile_names() from public;
grant execute on function private.visible_profile_names() to anon, authenticated;

comment on view public.profile_names is
  'P-01: nombre visible de anfitriones (con casa), autores de valoraciones y, para cada anfitrión, inquilinos de sus casas. Solo id y full_name.';

commit;
