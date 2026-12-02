-- =============================================================================
-- T03 · 4/4 — Storage: bucket público de fotos de casas
-- -----------------------------------------------------------------------------
-- Bucket público `house-photos` (lectura pública por URL). Rutas:
-- <house_id>/<n>.webp. Las políticas de subida por el anfitrión son de T14.
--
-- Aplicar en el SQL Editor de Supabase pegando el archivo entero.
-- =============================================================================

begin;

insert into storage.buckets (id, name, public)
values ('house-photos', 'house-photos', true)
on conflict (id) do nothing;

commit;
