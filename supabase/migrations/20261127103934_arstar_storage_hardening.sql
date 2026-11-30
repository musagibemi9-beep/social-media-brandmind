-- Synced from live supabase_migrations.schema_migrations (20261127103934).
-- Storage hardening: constrain types/sizes and scope writes per workspace folder.

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    update storage.buckets
       set file_size_limit = 26214400,
           allowed_mime_types = array[
             'image/jpeg','image/png','image/webp','image/gif','image/avif',
             'video/mp4','video/quicktime','video/webm',
             'application/pdf'
           ]
     where id = 'brandmind-media';

    drop policy if exists arstar_media_member_insert on storage.objects;
    create policy arstar_media_member_insert on storage.objects
      for insert to authenticated
      with check (
        bucket_id = 'brandmind-media'
        and exists (
          select 1 from public.workspace_members m
           where m.user_id = (select auth.uid())
             and m.workspace_id::text = (storage.foldername(name))[1]
        )
      );

    drop policy if exists arstar_media_member_update on storage.objects;
    create policy arstar_media_member_update on storage.objects
      for update to authenticated
      using (
        bucket_id = 'brandmind-media'
        and exists (
          select 1 from public.workspace_members m
           where m.user_id = (select auth.uid())
             and m.workspace_id::text = (storage.foldername(name))[1]
        )
      );

    drop policy if exists arstar_media_member_delete on storage.objects;
    create policy arstar_media_member_delete on storage.objects
      for delete to authenticated
      using (
        bucket_id = 'brandmind-media'
        and exists (
          select 1 from public.workspace_members m
           where m.user_id = (select auth.uid())
             and m.workspace_id::text = (storage.foldername(name))[1]
        )
      );
  end if;
exception when insufficient_privilege then
  null;
end $$;
