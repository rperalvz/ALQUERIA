-- =============================================================================
-- T05 — P-01: los perfiles dejan de ser legibles por cualquiera
-- -----------------------------------------------------------------------------
-- Hasta ahora `anon` y `authenticated` podían leer public.profiles entera
-- (nombre y rol de todos los usuarios). Con esta migración:
--
--   * Un visitante (anon) no tiene ningún acceso a public.profiles.
--   * Un usuario autenticado lee SOLO su propio perfil completo (incluido el
--     rol, que la app usa para autorizar).
--   * El nombre visible que necesitan el catálogo, la ficha y las valoraciones
--     se expone en la vista public.profile_names (columnas id y full_name, sin
--     rol), y solo de usuarios que ya son públicos por su actividad: anfitriones
--     con al menos una casa y autores de al menos una valoración. Así no se
--     puede enumerar a los usuarios registrados que no tienen ni casa ni
--     valoración.
--
-- Mecanismo (por qué vista + función en un esquema privado):
--   * La vista es `security_invoker`: se evalúa con los permisos de quien la
--     consulta, así que no dispara el lint "security_definer_view" de Supabase.
--   * Con RLS por filas no se pueden ocultar columnas (el rol) solo a las filas
--     ajenas, y los GRANT de columna son por rol de Postgres, no por fila. Por
--     eso la lectura de nombres ajenos pasa por private.visible_profile_names(),
--     SECURITY DEFINER (lee profiles saltándose RLS) pero limitada a devolver
--     id y full_name de los perfiles visibles.
--   * La función vive en el esquema `private`, que PostgREST no expone y sobre
--     el que anon/authenticated no tienen USAGE: no se puede llamar por la API
--     (recomendación de Supabase para funciones SECURITY DEFINER) y solo se
--     usa a través de la vista.
--
-- Políticas de T03 que consultan profiles (houses, house_photos y bookings)
-- solo leen el perfil del propio usuario (`p.id = auth.uid()` o
-- `p.id = h.host_id` con `h.host_id = auth.uid()`), que sigue siendo visible.
-- handle_new_user y cancel_booking son SECURITY DEFINER y las FK se comprueban
-- sin RLS, así que tampoco les afecta.
--
-- Provisional (SPEC P-01): se revisará para dejarlo definitivo.
--
-- Aplicar en el SQL Editor de Supabase pegando el archivo entero.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. profiles: fuera la lectura pública; cada usuario lee solo su perfil
-- -----------------------------------------------------------------------------
drop policy "profiles: lectura pública" on public.profiles;

-- anon no tiene nada que hacer en profiles: sin privilegio, una consulta falla
-- con "permission denied" en lugar de devolver 0 filas en silencio.
revoke select on table public.profiles from anon;

create policy "profiles: cada usuario lee su propio perfil"
  on public.profiles for select
  to authenticated
  using (id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- 2. Esquema privado (no expuesto por la API de Supabase)
-- -----------------------------------------------------------------------------
create schema if not exists private;

comment on schema private is
  'Funciones internas. No añadir a los "Exposed schemas" de la API de Supabase.';

-- Nadie salvo el propietario usa el esquema: sin USAGE, anon y authenticated
-- no pueden referenciar por nombre nada de `private` (tampoco funciones que se
-- añadan en el futuro). La vista public.profile_names sigue funcionando porque
-- guarda la referencia a la función ya resuelta (por OID): al consultarla solo
-- se comprueba el privilegio EXECUTE sobre la función.
revoke all on schema private from public;

-- -----------------------------------------------------------------------------
-- 3. Nombres visibles: anfitriones con casa y autores de valoraciones
-- -----------------------------------------------------------------------------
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
$$;

comment on function private.visible_profile_names() is
  'P-01: id y nombre de los anfitriones con alguna casa y de los autores de alguna valoración. Sin rol.';

revoke execute on function private.visible_profile_names() from public;
grant execute on function private.visible_profile_names() to anon, authenticated;

create view public.profile_names
with (security_invoker = true)
as
  select v.id, v.full_name
  from private.visible_profile_names() v;

comment on view public.profile_names is
  'P-01: nombre visible de anfitriones (con casa) y autores de valoraciones. Solo id y full_name.';

-- Supabase concede ALL por defecto en public: solo lectura.
revoke all on table public.profile_names from anon, authenticated;
grant select on table public.profile_names to anon, authenticated;

commit;
