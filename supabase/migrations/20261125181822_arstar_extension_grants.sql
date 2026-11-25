-- Additive extension registry. No grants issued and no live entitlement enforcement.
create table public.arstar_extension_grants (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 extension_key text not null check (extension_key in ('advancedBrand','advancedAnalytics','campaigns','recurringWorkflows','multiBrandCampaigns','bulkDesign','teamWorkflows','crm','customerEmailDraft','customerEmailSend','customerMessaging','conversionAnalytics','storageMB','brands','socialAccounts','publications','teamMembers','aiActions')),
 units integer not null default 1 check (units > 0),
 starts_at timestamptz not null,
 expires_at timestamptz not null,
 revoked_at timestamptz,
 created_at timestamptz not null default now(),
 check (expires_at > starts_at),
 check (extension_key in ('storageMB','brands','socialAccounts','publications','teamMembers','aiActions') or units=1)
);
create index arstar_extension_grants_workspace on public.arstar_extension_grants(workspace_id,expires_at);
alter table public.arstar_extension_grants enable row level security;
revoke all on public.arstar_extension_grants from public,anon,authenticated;
grant select on public.arstar_extension_grants to authenticated;
grant select,insert,update on public.arstar_extension_grants to service_role;
create policy arstar_extension_grants_member_read on public.arstar_extension_grants for select to authenticated
using (exists (select 1 from public.workspace_members m where m.workspace_id=arstar_extension_grants.workspace_id and m.user_id=(select auth.uid())));
