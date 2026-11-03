-- Safety regression: non-owner browser roles must not hold privileges
-- that bypass row-level security or alter trigger behavior.
do $assert$
declare
  bad_table text;
begin
  select c.relname into bad_table
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and c.relkind in ('r','p')
    and (
      has_table_privilege('authenticated',c.oid,'TRUNCATE')
      or has_table_privilege('anon',c.oid,'TRUNCATE')
      or has_table_privilege('authenticated',c.oid,'TRIGGER')
      or has_table_privilege('anon',c.oid,'TRIGGER')
      or has_table_privilege('authenticated',c.oid,'REFERENCES')
      or has_table_privilege('anon',c.oid,'REFERENCES')
    )
  limit 1;
  if bad_table is not null then
    raise exception 'Browser role has unsafe table privilege on %. RLS does not protect TRUNCATE.',bad_table;
  end if;
  if not has_table_privilege('service_role','public.content_items','SELECT') then
    raise exception 'The service role lost required application table access.';
  end if;
end
$assert$;
select 'PASS: browser roles cannot TRUNCATE, manage TRIGGERs, or create REFERENCES on public tables' as result;
