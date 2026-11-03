-- P0: browser roles must never be able to TRUNCATE tenant tables.
-- TRUNCATE bypasses row-level security and can destroy other tenants' data.
-- Keep existing row-level SELECT/INSERT/UPDATE/DELETE policies unchanged.
revoke truncate, trigger, references
  on all tables in schema public
  from anon, authenticated;

-- Avoid reintroducing these broad permissions on future postgres-owned tables.
alter default privileges for role postgres in schema public
  revoke truncate, trigger, references on tables from anon, authenticated;
