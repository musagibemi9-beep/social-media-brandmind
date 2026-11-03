-- P1: audit human resolution of uncertain provider outcomes.
-- An uncertain target is NOT retried automatically; admins must inspect the
-- native social platform and explicitly attest to the result.
create table if not exists public.publishing_manual_resolutions (
  id uuid primary key default gen_random_uuid(),
  content_target_id uuid not null references public.content_targets(id),
  content_id uuid not null references public.content_items(id),
  brand_id uuid not null references public.brands(id),
  resolved_by uuid not null references auth.users(id),
  resolution text not null check (resolution in ('published','failed')),
  evidence_url text,
  explanation text not null,
  resolved_at timestamptz not null default now()
);
create index if not exists publishing_manual_resolutions_brand_time_idx
  on public.publishing_manual_resolutions(brand_id,resolved_at desc);
create unique index if not exists publishing_manual_resolutions_target_idx
  on public.publishing_manual_resolutions(content_target_id);
alter table public.publishing_manual_resolutions enable row level security;
revoke all on public.publishing_manual_resolutions from public,anon,authenticated;
grant select,insert on public.publishing_manual_resolutions to service_role;

create or replace function public.resolve_uncertain_publishing_target(
 p_target_id uuid,
 p_actor_id uuid,
 p_resolution text,
 p_evidence_url text,
 p_explanation text
) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
 v_content_id uuid;
 v_brand_id uuid;
 v_workspace_id uuid;
 v_account_brand_id uuid;
 v_platform text;
 v_status text;
 v_updated_at timestamptz;
 v_host text;
 v_new_parent text;
begin
 if p_target_id is null or p_actor_id is null
    or p_resolution not in ('published','failed') then
   raise exception 'Invalid resolution request.' using errcode='22023';
 end if;
 if length(trim(coalesce(p_explanation,''))) < 16
    or length(coalesce(p_explanation,'')) > 1500 then
   raise exception 'Explain what you checked (16 to 1500 characters).' using errcode='22023';
 end if;

 select t.content_id into v_content_id
 from public.content_targets t where t.id=p_target_id;
 if v_content_id is null then raise exception 'Target not found.' using errcode='22023'; end if;

 -- Always lock the parent BEFORE the target, matching reconciler lock order.
 select ci.brand_id,b.workspace_id into v_brand_id,v_workspace_id
 from public.content_items ci
 join public.brands b on b.id=ci.brand_id
 where ci.id=v_content_id for update of ci;
 if not found then raise exception 'Content not found.' using errcode='22023'; end if;

 if not exists (
   select 1 from public.workspace_members wm
   where wm.workspace_id=v_workspace_id and wm.user_id=p_actor_id
     and wm.role in ('owner','admin')
 ) then
   raise exception 'Only workspace owners and admins may resolve uncertain posts.' using errcode='42501';
 end if;

 select t.status,t.updated_at,a.brand_id,a.platform
 into v_status,v_updated_at,v_account_brand_id,v_platform
 from public.content_targets t
 join public.social_accounts a on a.id=t.social_account_id
 where t.id=p_target_id and t.content_id=v_content_id for update of t;
 if not found or v_account_brand_id<>v_brand_id then
   raise exception 'Target or account does not belong to this content brand.' using errcode='42501';
 end if;
 if v_status<>'publishing' or v_updated_at > now()-interval '10 minutes' then
   raise exception 'Only publishing attempts older than 10 minutes can be resolved.' using errcode='23514';
 end if;

 if p_resolution='published' then
   if length(coalesce(p_evidence_url,''))>2048
      or coalesce(p_evidence_url,'') !~ '^https://[^/?#]+/[^[:space:]]+'
      or position('@' in coalesce(p_evidence_url,''))>0 then
      raise exception 'A direct HTTPS social-post link is required for a confirmed publication.' using errcode='22023';
   end if;
   v_host:=lower(split_part(split_part(p_evidence_url,'/',3),':',1));
   if not (
     (v_platform='facebook' and v_host in ('facebook.com','www.facebook.com','m.facebook.com'))
     or (v_platform='instagram' and v_host in ('instagram.com','www.instagram.com'))
     or (v_platform='linkedin' and v_host in ('linkedin.com','www.linkedin.com'))
     or (v_platform='x' and v_host in ('x.com','www.x.com','twitter.com','www.twitter.com'))
     or (v_platform='bluesky' and v_host='bsky.app')
   ) then
     raise exception 'Post URL must belong to the selected social provider.' using errcode='22023';
   end if;
   update public.content_targets set status='published',
     published_at=now(),last_error=null,updated_at=now()
   where id=p_target_id;
   update public.publishing_attempts set status='succeeded',
     provider_response=coalesce(provider_response,'{}'::jsonb) ||
       pg_catalog.jsonb_build_object('manualVerification',true,'evidenceUrl',p_evidence_url)
   where content_target_id=p_target_id and status='started';
 else
   if nullif(trim(coalesce(p_evidence_url,'')),'') is not null then
     raise exception 'Do not attach a publication link when confirming absence.' using errcode='22023';
   end if;
   update public.content_targets set status='failed',
      last_error='Manually verified absent from provider. Review before explicitly retrying.',
      updated_at=now()
   where id=p_target_id;
   update public.publishing_attempts set status='failed',
      error_message='Manually verified absent from provider; no automated retry.'
   where content_target_id=p_target_id and status='started';
 end if;
 insert into public.publishing_manual_resolutions
  (content_target_id,content_id,brand_id,resolved_by,resolution,evidence_url,explanation)
 values (p_target_id,v_content_id,v_brand_id,p_actor_id,p_resolution,
   case when p_resolution='published' then p_evidence_url else null end,trim(p_explanation));
 v_new_parent:=public.reconcile_content_publishing_state(v_content_id);
 return pg_catalog.jsonb_build_object('targetId',p_target_id,'contentId',v_content_id,
    'status',p_resolution,'aggregateStatus',v_new_parent,'manuallyVerified',true);
end;
$$;
revoke all on function public.resolve_uncertain_publishing_target(uuid,uuid,text,text,text)
  from public,anon,authenticated;
grant execute on function public.resolve_uncertain_publishing_target(uuid,uuid,text,text,text)
  to service_role;
