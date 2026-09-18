insert into storage.buckets (id, name, public)
values ('brandmind-media', 'brandmind-media', true)
on conflict (id) do update set public = excluded.public;

drop policy if exists "brandmind_media_read" on storage.objects;
create policy "brandmind_media_read" on storage.objects
for select using (bucket_id = 'brandmind-media');

drop policy if exists "brandmind_media_insert" on storage.objects;
create policy "brandmind_media_insert" on storage.objects
for insert to authenticated
with check (bucket_id = 'brandmind-media');

drop policy if exists "brandmind_media_delete" on storage.objects;
create policy "brandmind_media_delete" on storage.objects
for delete to authenticated
using (bucket_id = 'brandmind-media' and owner_id = auth.uid()::text);
