-- Transactional RLS regression test: runs as two existing authorized-user IDs,
-- uses two temporary fixture workspaces and rolls back ALL inserts at the end.
-- Requires a privileged SQL session and at least two auth users.
begin;

do $test_setup$
declare
  user_a uuid;
  user_b uuid;
  workspace_a uuid := gen_random_uuid();
  workspace_b uuid := gen_random_uuid();
begin
  select id into user_a from auth.users order by id limit 1;
  select id into user_b from auth.users where id <> user_a order by id limit 1;
  if user_a is null or user_b is null then
    raise exception 'Two auth users are required to run tenant isolation regression.';
  end if;

  perform set_config('brandmind.test.user_a', user_a::text, true);
  perform set_config('brandmind.test.user_b', user_b::text, true);
  perform set_config('brandmind.test.workspace_a', workspace_a::text, true);
  perform set_config('brandmind.test.workspace_b', workspace_b::text, true);

  insert into public.workspaces (id, name, slug, owner_id)
  values
    (workspace_a, 'Tenant isolation test A', 'bm-rls-test-' || workspace_a::text, user_a),
    (workspace_b, 'Tenant isolation test B', 'bm-rls-test-' || workspace_b::text, user_b);
  insert into public.workspace_members (workspace_id,user_id,role)
  values (workspace_a,user_a,'owner'), (workspace_b,user_b,'owner');
end;
$test_setup$;

set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('brandmind.test.user_a'), true);

do $test_a$
declare
  user_a uuid := current_setting('brandmind.test.user_a')::uuid;
  user_b uuid := current_setting('brandmind.test.user_b')::uuid;
  workspace_a uuid := current_setting('brandmind.test.workspace_a')::uuid;
  workspace_b uuid := current_setting('brandmind.test.workspace_b')::uuid;
  n integer;
  blocked boolean;
begin
  if (select auth.uid()) is distinct from user_a then raise exception 'Test auth identity mismatch A.'; end if;
  if not brandmind_private.is_workspace_owner(workspace_a) then raise exception 'Owner A is not recognized.'; end if;
  if brandmind_private.is_workspace_owner(workspace_b) then raise exception 'Cross-tenant owner false positive.'; end if;

  select count(*) into n from public.workspace_members where workspace_id=workspace_b;
  if n <> 0 then raise exception 'Cross-tenant members visible to A.'; end if;

  blocked := false;
  begin
    insert into public.workspace_members(workspace_id,user_id,role)
    values (workspace_b,user_a,'admin');
  exception when insufficient_privilege then
    blocked := true;
  end;
  if not blocked then raise exception 'CROSS TENANT INSERT WAS NOT BLOCKED.'; end if;

  blocked := false;
  begin
    insert into public.workspace_members(workspace_id,user_id,role)
    values (workspace_a,user_b,'owner');
  exception when insufficient_privilege then
    blocked := true;
  end;
  if not blocked then raise exception 'Forged owner membership was accepted.'; end if;

  update public.workspace_members set role='member'
    where workspace_id=workspace_b and user_id=user_b;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'CROSS TENANT UPDATE WAS NOT BLOCKED.'; end if;

  delete from public.workspace_members
    where workspace_id=workspace_b and user_id=user_b;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'CROSS TENANT DELETE WAS NOT BLOCKED.'; end if;

  update public.workspace_members set role='member'
    where workspace_id=workspace_a and user_id=user_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'Owner self-demotion was allowed.'; end if;

  insert into public.workspace_members(workspace_id,user_id,role)
    values (workspace_a,user_b,'admin');
  select count(*) into n from public.workspace_members
    where workspace_id=workspace_a and user_id=user_b and role='admin';
  if n <> 1 then raise exception 'Legitimate owner-to-admin invite failed.'; end if;
end;
$test_a$;

select set_config('request.jwt.claim.sub', current_setting('brandmind.test.user_b'), true);

do $test_b$
declare
  user_a uuid := current_setting('brandmind.test.user_a')::uuid;
  user_b uuid := current_setting('brandmind.test.user_b')::uuid;
  workspace_a uuid := current_setting('brandmind.test.workspace_a')::uuid;
  workspace_b uuid := current_setting('brandmind.test.workspace_b')::uuid;
  n integer;
begin
  if (select auth.uid()) is distinct from user_b then raise exception 'Test auth identity mismatch B.'; end if;
  if not brandmind_private.is_workspace_admin(workspace_a) then raise exception 'Admin B in workspace A not recognized.'; end if;
  if brandmind_private.is_workspace_owner(workspace_a) then raise exception 'Admin B promoted to owner.'; end if;

  update public.workspace_members set role='owner'
    where workspace_id=workspace_a and user_id=user_b;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'ADMIN SELF PROMOTION WAS NOT BLOCKED.'; end if;

  update public.workspace_members set role='member'
    where workspace_id=workspace_a and user_id=user_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'ADMIN ALTERED OWNER ROLE.'; end if;

  delete from public.workspace_members
    where workspace_id=workspace_a and user_id=user_a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'ADMIN DELETED OWNER.'; end if;

  delete from public.workspace_members
    where workspace_id=workspace_b and user_id=user_b;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'OWNER ROW DELETED.'; end if;

  insert into public.workspace_members(workspace_id,user_id,role)
    values (workspace_b,user_a,'member');
  delete from public.workspace_members
    where workspace_id=workspace_b and user_id=user_a;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Legitimate owner member removal failed.'; end if;
end;
$test_b$;

select set_config('request.jwt.claim.sub', current_setting('brandmind.test.user_a'), true);

do $test_owner_management$
declare
  user_b uuid := current_setting('brandmind.test.user_b')::uuid;
  workspace_a uuid := current_setting('brandmind.test.workspace_a')::uuid;
  n integer;
begin
  update public.workspace_members set role='member'
    where workspace_id=workspace_a and user_id=user_b;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Owner could not demote invited admin.'; end if;
  delete from public.workspace_members where workspace_id=workspace_a and user_id=user_b;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Owner could not remove ordinary member.'; end if;
end;
$test_owner_management$;


do $test_column_privileges$
begin
  if not has_column_privilege('authenticated','public.workspace_members','role','UPDATE')
     or has_column_privilege('authenticated','public.workspace_members','workspace_id','UPDATE')
     or has_column_privilege('authenticated','public.workspace_members','user_id','UPDATE')
     or has_column_privilege('authenticated','public.workspace_members','created_at','UPDATE') then
    raise exception 'Authenticated membership UPDATE grants are too broad.';
  end if;
  if (select auth.uid()) is null then
    raise exception 'RLS scenario has no authenticated identity.';
  end if;
end;
$test_column_privileges$;

rollback;
select 'PASS: two workspaces; cross-tenant reads and writes blocked; owner/admin permissions and owner bootstrap preserved; test fixtures rolled back.' as result;
