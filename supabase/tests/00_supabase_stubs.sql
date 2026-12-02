-- =============================================================================
-- SOLO PARA TESTS LOCALES. NUNCA aplicar en Supabase.
-- -----------------------------------------------------------------------------
-- Imita lo mínimo que Supabase ya trae de serie para poder aplicar las
-- migraciones sobre un Postgres limpio (imagen oficial postgres:17):
--   * roles anon, authenticated y service_role;
--   * esquemas auth, extensions y storage;
--   * auth.users y auth.uid() (lee request.jwt.claim.sub, como Supabase);
--   * storage.buckets (con file_size_limit y allowed_mime_types) y
--     storage.objects con RLS activado y storage.foldername(), como en
--     Supabase;
--   * privilegios por defecto de Supabase en el esquema public (ALL a los
--     tres roles), para comprobar que las migraciones los restringen.
-- =============================================================================

create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;

create schema auth;
create schema extensions;
create schema storage;

grant usage on schema public, auth, extensions, storage to anon, authenticated, service_role;

create table auth.users (
  id                  uuid primary key default gen_random_uuid(),
  email               text,
  raw_user_meta_data  jsonb,
  created_at          timestamptz not null default now()
);

create function auth.uid()
returns uuid
language sql
stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;

grant execute on function auth.uid() to anon, authenticated, service_role;

create table storage.buckets (
  id                  text primary key,
  name                text not null unique,
  public              boolean default false,
  file_size_limit     bigint,
  allowed_mime_types  text[],
  created_at          timestamptz default now()
);

-- Como en Supabase: RLS activado y ALL a los tres roles (la RLS es la barrera).
-- Se omiten las columnas que no usamos (owner, metadata, version…).
create table storage.objects (
  id          uuid primary key default gen_random_uuid(),
  bucket_id   text references storage.buckets (id),
  name        text,
  owner_id    text,
  created_at  timestamptz default now(),
  constraint objects_bucketid_name_key unique (bucket_id, name)
);
alter table storage.objects enable row level security;
grant all on table storage.objects to anon, authenticated, service_role;

-- Copia fiel de la función de Supabase: carpetas de una ruta (sin el archivo).
create function storage.foldername(name text)
returns text[]
language plpgsql
as $$
declare
  _parts text[];
begin
  select string_to_array(name, '/') into _parts;
  return _parts[1:array_length(_parts, 1) - 1];
end
$$;
grant execute on function storage.foldername(text) to anon, authenticated, service_role;

alter default privileges in schema public
  grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public
  grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public
  grant all on sequences to anon, authenticated, service_role;
