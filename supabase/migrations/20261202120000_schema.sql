-- =============================================================================
-- T03 · 1/4 — Esquema: tablas, claves, restricciones e índices
-- -----------------------------------------------------------------------------
-- Modelo de datos de docs/SPEC.md (sección 3) y las reglas de negocio que se
-- pueden garantizar de forma declarativa (sección 4):
--   R-01 (EXCLUDE), R-02 (check_out > check_in), H-02, V-02, V-03,
--   status ∈ ('confirmed','cancelled') y role ∈ ('host','guest').
-- Las reglas que dependen de otras tablas o de la fecha actual (R-02 hoy, R-03,
-- R-04) están en la migración 2/4 (triggers) y los permisos en la 3/4 (RLS).
--
-- Aplicar en el SQL Editor de Supabase pegando el archivo entero.
-- =============================================================================

begin;

-- btree_gist permite combinar `uuid WITH =` y `daterange WITH &&` en el mismo
-- índice GiST, necesario para la restricción de exclusión de R-01.
create extension if not exists btree_gist with schema extensions;

-- -----------------------------------------------------------------------------
-- profiles: una fila por usuario de auth.users (la crea un trigger, ver 2/4)
-- -----------------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null,
  role        text not null,
  created_at  timestamptz not null default now(),

  constraint profiles_full_name_length
    check (char_length(btrim(full_name)) between 1 and 100),
  constraint profiles_role_valid
    check (role in ('host', 'guest'))
);

comment on table public.profiles is
  'Perfil público de cada usuario. El rol se fija en el registro y no se puede cambiar.';

-- -----------------------------------------------------------------------------
-- houses
-- -----------------------------------------------------------------------------
create table public.houses (
  id               uuid primary key default gen_random_uuid(),
  host_id          uuid not null default auth.uid()
                     references public.profiles (id) on delete cascade,
  title            text not null,
  description      text not null default '',
  province         text not null,
  price_per_night  numeric(10, 2) not null,
  max_guests       integer not null,
  bedrooms         integer not null,
  pets_allowed     boolean not null default false,
  has_pool         boolean not null default false,
  has_wifi         boolean not null default false,
  created_at       timestamptz not null default now(),

  constraint houses_title_not_blank      check (char_length(btrim(title)) > 0),
  constraint houses_province_not_blank   check (char_length(btrim(province)) > 0),
  -- H-02
  constraint houses_price_per_night_positive check (price_per_night > 0),
  constraint houses_max_guests_min_1         check (max_guests >= 1),
  constraint houses_bedrooms_min_1           check (bedrooms >= 1)
);

create index houses_host_id_idx on public.houses (host_id);

comment on table public.houses is 'Casas rurales publicadas por anfitriones.';

-- -----------------------------------------------------------------------------
-- house_photos: rutas dentro del bucket público `house-photos`
-- -----------------------------------------------------------------------------
create table public.house_photos (
  id          uuid primary key default gen_random_uuid(),
  house_id    uuid not null references public.houses (id) on delete cascade,
  path        text not null,
  position    integer not null default 0,
  created_at  timestamptz not null default now(),

  constraint house_photos_path_not_blank check (char_length(btrim(path)) > 0),
  constraint house_photos_position_non_negative check (position >= 0),
  -- Un orden estable de la galería; además sirve de índice para la FK house_id.
  constraint house_photos_house_id_position_key unique (house_id, position)
);

comment on column public.house_photos.path is
  'Ruta del objeto en el bucket house-photos: <house_id>/<n>.webp';

-- -----------------------------------------------------------------------------
-- bookings
-- -----------------------------------------------------------------------------
create table public.bookings (
  id            uuid primary key default gen_random_uuid(),
  -- RESTRICT: no se borra una casa ni un perfil con reservas (histórico).
  house_id      uuid not null references public.houses (id) on delete restrict,
  guest_id      uuid not null default auth.uid()
                  references public.profiles (id) on delete restrict,
  check_in      date not null,
  check_out     date not null,
  guests        integer not null,
  -- R-04: lo calcula siempre el trigger bookings_30_compute_total_price.
  total_price   numeric(12, 2) not null,
  status        text not null default 'confirmed',
  cancelled_by  uuid references public.profiles (id) on delete set null,
  cancelled_at  timestamptz,
  created_at    timestamptz not null default now(),

  -- R-02 (parte inmutable). La parte "check_in >= hoy" NO puede ser un CHECK:
  -- "hoy" no es inmutable y un CHECK así invalidaría filas antiguas al
  -- restaurar un dump. Se garantiza con el trigger bookings_10_check_in_not_past
  -- (hoy = public.today_madrid(), ver migración 2/4).
  constraint bookings_check_out_after_check_in check (check_out > check_in),
  constraint bookings_guests_min_1 check (guests >= 1),
  constraint bookings_total_price_positive check (total_price > 0),
  constraint bookings_status_valid check (status in ('confirmed', 'cancelled')),
  -- C-03: una reserva confirmada no tiene datos de cancelación y una cancelada
  -- siempre guarda cuándo se canceló (cancelled_by puede quedar a null si se
  -- borra el perfil que canceló).
  constraint bookings_cancellation_consistent check (
    (status = 'confirmed' and cancelled_by is null and cancelled_at is null)
    or (status = 'cancelled' and cancelled_at is not null)
  ),
  -- R-01 / C-04: sin solapes entre reservas CONFIRMADAS de la misma casa.
  -- Rango semiabierto [check_in, check_out): se puede entrar el día que sale
  -- el anterior. Las canceladas quedan fuera del WHERE y liberan las fechas.
  constraint bookings_no_overlap exclude using gist (
    house_id with =,
    daterange(check_in, check_out, '[)') with &&
  ) where (status = 'confirmed'),
  -- Destino de la FK compuesta de reviews: garantiza que house_id y guest_id
  -- de una valoración coinciden con los de su reserva.
  constraint bookings_id_house_id_guest_id_key unique (id, house_id, guest_id)
);

create index bookings_house_id_idx on public.bookings (house_id);
create index bookings_guest_id_idx on public.bookings (guest_id);
create index bookings_cancelled_by_idx on public.bookings (cancelled_by);

comment on table public.bookings is
  'Reservas. Solo se crean por INSERT (guest) y solo se modifican vía cancel_booking().';

-- -----------------------------------------------------------------------------
-- reviews
-- -----------------------------------------------------------------------------
create table public.reviews (
  id          uuid primary key default gen_random_uuid(),
  booking_id  uuid not null,
  -- house_id y guest_id los rellena el trigger reviews_10_fill_from_booking.
  house_id    uuid not null references public.houses (id) on delete cascade,
  guest_id    uuid not null references public.profiles (id) on delete cascade,
  rating      smallint not null,
  comment     text not null default '',
  created_at  timestamptz not null default now(),

  -- V-02: una valoración por reserva.
  constraint reviews_booking_id_key unique (booking_id),
  -- V-03
  constraint reviews_rating_range check (rating between 1 and 5),
  constraint reviews_comment_length check (char_length(comment) <= 1000),
  constraint reviews_booking_fkey foreign key (booking_id, house_id, guest_id)
    references public.bookings (id, house_id, guest_id) on delete cascade
);

create index reviews_house_id_idx on public.reviews (house_id);
create index reviews_guest_id_idx on public.reviews (guest_id);

comment on table public.reviews is
  'Valoraciones de estancias terminadas. Una por reserva; no se editan ni se borran.';

commit;
