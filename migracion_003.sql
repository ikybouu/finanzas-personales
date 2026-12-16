-- Ejecutar una sola vez, después de migracion_002.sql
begin;
alter table public.movements
  add column ruc_emisor text check (ruc_emisor ~ '^[0-9]{11}$'),
  add column comprobante text,
  add column foto_path text;
create unique index movements_boleta_unica on public.movements (user_id, ruc_emisor, comprobante)
  where ruc_emisor is not null;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('boletas', 'boletas', false, 2097152, array['image/jpeg']);

create policy "boletas propias" on storage.objects for all to authenticated
  using (bucket_id = 'boletas' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'boletas' and (storage.foldername(name))[1] = (select auth.uid())::text);
commit;
