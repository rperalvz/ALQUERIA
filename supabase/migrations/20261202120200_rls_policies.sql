-- =============================================================================
-- T03 · 3/4 — Row Level Security, políticas y privilegios
-- -----------------------------------------------------------------------------
-- D-05: RLS activado en TODAS las tablas, con políticas explícitas.
-- Además de las políticas, los privilegios de tabla se conceden de forma
-- explícita (Supabase concede ALL por defecto a anon y authenticated): así un
-- UPDATE/DELETE no permitido falla con "permission denied" en lugar de no
-- hacer nada en silencio, y TRUNCATE (que ignora RLS) queda fuera.
--
-- Se usa `(select auth.uid())` para que Postgres evalúe auth.uid() una sola vez
-- por consulta y no por fila (recomendación de Supabase).
--
-- Aplicar en el SQL Editor de Supabase pegando el archivo entero.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- Activar RLS en todas las tablas
-- -----------------------------------------------------------------------------
alter table public.profiles     enable row level security;
alter table public.houses       enable row level security;
alter table public.house_photos enable row level security;
alter table public.bookings     enable row level security;
alter table public.reviews      enable row level security;

-- -----------------------------------------------------------------------------
-- Privilegios explícitos por tabla
-- -----------------------------------------------------------------------------
revoke all on table
  public.profiles, public.houses, public.house_photos, public.bookings, public.reviews
from anon, authenticated;

-- Lectura pública (catálogo, fichas, nombres y valoraciones visibles sin login).
grant select on table public.profiles, public.houses, public.house_photos, public.reviews
  to anon, authenticated;

-- profiles: el usuario solo puede cambiar su nombre; el rol es inmutable.
-- Las filas las crea el trigger handle_new_user (no hay INSERT para clientes).
grant update (full_name) on table public.profiles to authenticated;

-- houses / house_photos: gestión por el anfitrión propietario (H-01, vía RLS).
grant insert, update, delete on table public.houses, public.house_photos to authenticated;

-- bookings: solo usuarios autenticados la ven/crean. Sin UPDATE ni DELETE (C-05):
-- las cancelaciones pasan por public.cancel_booking().
grant select, insert on table public.bookings to authenticated;

-- reviews: solo se crean (V-01). Sin UPDATE ni DELETE.
grant insert on table public.reviews to authenticated;

-- -----------------------------------------------------------------------------
-- profiles
-- -----------------------------------------------------------------------------
create policy "profiles: lectura pública"
  on public.profiles for select
  to anon, authenticated
  using (true);

create policy "profiles: cada usuario actualiza solo su perfil"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- houses (H-01)
-- -----------------------------------------------------------------------------
create policy "houses: lectura pública"
  on public.houses for select
  to anon, authenticated
  using (true);

create policy "houses: solo un host crea casas a su nombre"
  on public.houses for insert
  to authenticated
  with check (
    host_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'host'
    )
  );

create policy "houses: el host propietario edita sus casas"
  on public.houses for update
  to authenticated
  using (
    host_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'host'
    )
  )
  -- Impide además traspasar la casa a otro usuario.
  with check (host_id = (select auth.uid()));

create policy "houses: el host propietario borra sus casas"
  on public.houses for delete
  to authenticated
  using (
    host_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'host'
    )
  );

-- -----------------------------------------------------------------------------
-- house_photos (H-01: solo el host propietario de la casa)
-- -----------------------------------------------------------------------------
create policy "house_photos: lectura pública"
  on public.house_photos for select
  to anon, authenticated
  using (true);

create policy "house_photos: el host propietario añade fotos a sus casas"
  on public.house_photos for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.houses h
      join public.profiles p on p.id = h.host_id
      where h.id = house_photos.house_id
        and h.host_id = (select auth.uid())
        and p.role = 'host'
    )
  );

create policy "house_photos: el host propietario edita las fotos de sus casas"
  on public.house_photos for update
  to authenticated
  using (
    exists (
      select 1
      from public.houses h
      join public.profiles p on p.id = h.host_id
      where h.id = house_photos.house_id
        and h.host_id = (select auth.uid())
        and p.role = 'host'
    )
  )
  with check (
    exists (
      select 1
      from public.houses h
      join public.profiles p on p.id = h.host_id
      where h.id = house_photos.house_id
        and h.host_id = (select auth.uid())
        and p.role = 'host'
    )
  );

create policy "house_photos: el host propietario borra las fotos de sus casas"
  on public.house_photos for delete
  to authenticated
  using (
    exists (
      select 1
      from public.houses h
      join public.profiles p on p.id = h.host_id
      where h.id = house_photos.house_id
        and h.host_id = (select auth.uid())
        and p.role = 'host'
    )
  );

-- -----------------------------------------------------------------------------
-- bookings
-- -----------------------------------------------------------------------------
create policy "bookings: el guest ve sus reservas y el host las de sus casas"
  on public.bookings for select
  to authenticated
  using (
    guest_id = (select auth.uid())
    or exists (
      select 1 from public.houses h
      where h.id = bookings.house_id and h.host_id = (select auth.uid())
    )
  );

-- R-06: solo un guest, a su nombre, y siempre como 'confirmed' sin datos de
-- cancelación. R-05: nunca sobre una casa propia.
create policy "bookings: solo un guest crea reservas a su nombre"
  on public.bookings for insert
  to authenticated
  with check (
    guest_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'guest'
    )
    and status = 'confirmed'
    and cancelled_by is null
    and cancelled_at is null
    and not exists (
      select 1 from public.houses h
      where h.id = bookings.house_id and h.host_id = (select auth.uid())
    )
  );

-- C-05: a propósito NO hay políticas de UPDATE ni de DELETE en bookings.

-- -----------------------------------------------------------------------------
-- reviews
-- -----------------------------------------------------------------------------
create policy "reviews: lectura pública"
  on public.reviews for select
  to anon, authenticated
  using (true);

-- V-01: solo el guest de una reserva confirmada y ya terminada
-- (check_out <= hoy en Europe/Madrid, ver public.today_madrid()).
-- house_id/guest_id los fija el trigger reviews_10_fill_from_booking a partir
-- de la reserva, antes de evaluar esta política.
create policy "reviews: el guest valora su reserva confirmada y terminada"
  on public.reviews for insert
  to authenticated
  with check (
    guest_id = (select auth.uid())
    and exists (
      select 1 from public.bookings b
      where b.id = reviews.booking_id
        and b.guest_id = (select auth.uid())
        and b.house_id = reviews.house_id
        and b.status = 'confirmed'
        and b.check_out <= (select public.today_madrid())
    )
  );

-- A propósito NO hay políticas de UPDATE ni de DELETE en reviews.

commit;
