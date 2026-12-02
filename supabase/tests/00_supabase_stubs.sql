-- =============================================================================
-- SOLO PARA TESTS LOCALES. NUNCA aplicar en Supabase.
-- -----------------------------------------------------------------------------
-- Imita lo mínimo que Supabase ya trae de serie para poder aplicar las
-- migraciones sobre un Postgres limpio (imagen oficial postgres:17):
--   * roles anon, authenticated y service_role;
--   * esquemas auth, extensions y storage;
--   * auth.users y auth.uid() (lee request.jwt.claim.sub, como Supabase);
--   * storage.buckets;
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
  id          text primary key,
  name        text not null unique,
  public      boolean default false,
  created_at  timestamptz default now()
);

alter default privileges in schema public
  grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public
  grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public
  grant all on sequences to anon, authenticated, service_role;
