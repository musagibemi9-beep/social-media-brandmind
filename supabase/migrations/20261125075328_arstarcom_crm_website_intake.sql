-- Website intake: service-only key management, authenticated review, no automated messaging.
create table public.brandmind_crm_website_keys (
 brand_id uuid primary key references public.brands(id) on delete cascade,
 key_hash text not null unique check(key_hash ~ '^[a-f0-9]{64}$'),
 created_by uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 revoked_at timestamptz
);
alter table public.brandmind_crm_website_keys enable row level security;
revoke all on public.brandmind_crm_website_keys from public,anon,authenticated;
grant all on public.brandmind_crm_website_keys to service_role;
create table public.brandmind_crm_website_inquiries (
 id uuid primary key default gen_random_uuid(),
 brand_id uuid not null references public.brands(id) on delete cascade,
 submission_id uuid not null,
 contact_name text not null check(char_length(btrim(contact_name)) between 2 and 140),
 email text not null check(char_length(email) between 3 and 254),
 company text check(company is null or char_length(company)<=140),
 message text not null check(char_length(btrim(message)) between 1 and 3000),
 consent_at timestamptz not null default now(),
 created_at timestamptz not null default now(),
 state text not null default 'new' check(state in ('new','accepted','dismissed')),
 lead_id uuid,
 reviewed_by uuid references auth.users(id) on delete set null,
 reviewed_at timestamptz,
 unique(brand_id,submission_id),
 foreign key(lead_id,brand_id) references public.brandmind_crm_leads(id,brand_id) on delete cascade,
 check((state='accepted')=(lead_id is not null))
);
create index crm_website_inquiries_recent on public.brandmind_crm_website_inquiries(brand_id,created_at desc);
alter table public.brandmind_crm_website_inquiries enable row level security;
revoke all on public.brandmind_crm_website_inquiries from public,anon,authenticated;
grant select on public.brandmind_crm_website_inquiries to authenticated;
grant all on public.brandmind_crm_website_inquiries to service_role;
create policy crm_website_inquiries_read on public.brandmind_crm_website_inquiries for select to authenticated
using(exists(select 1 from public.brands b where b.id=brand_id and public.is_workspace_member(b.workspace_id)));
create function public.arstarcom_receive_website_inquiry(p_hash text,p_submission uuid,p_name text,p_email text,p_company text,p_message text,p_consent boolean)
returns text language plpgsql security invoker set search_path='' as $$
declare k record;
begin
 if p_consent is distinct from true or p_submission is null or p_name is null or p_email is null or p_message is null then return 'invalid'; end if;
 select * into k from public.brandmind_crm_website_keys where key_hash=p_hash and revoked_at is null for update;
 if not found then return 'unauthorized'; end if;
 if not exists(select 1 from public.brands b join public.workspace_members m on m.workspace_id=b.workspace_id where b.id=k.brand_id and b.status<>'archived' and m.user_id=k.created_by and m.role in ('owner','admin')) then return 'unauthorized'; end if;
 if exists(select 1 from public.brandmind_crm_website_inquiries where brand_id=k.brand_id and submission_id=p_submission) then return 'duplicate'; end if;
 if (select count(*) from public.brandmind_crm_website_inquiries where brand_id=k.brand_id and created_at>now()-interval '1 hour')>=20 or (select count(*) from public.brandmind_crm_website_inquiries where brand_id=k.brand_id and created_at>now()-interval '1 day')>=100 then return 'limited'; end if;
 insert into public.brandmind_crm_website_inquiries(brand_id,submission_id,contact_name,email,company,message) values(k.brand_id,p_submission,p_name,lower(p_email),nullif(p_company,''),p_message);
 return 'received';
end $$;
revoke all on function public.arstarcom_receive_website_inquiry(text,uuid,text,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.arstarcom_receive_website_inquiry(text,uuid,text,text,text,text,boolean) to service_role;
create function public.arstarcom_review_website_inquiry(p_brand uuid,p_inquiry uuid,p_user uuid,p_decision text)
returns text language plpgsql security invoker set search_path='' as $$
declare q record; existing uuid; new_lead uuid; matches int;
begin
 if p_decision is null or p_decision not in ('accept','dismiss') then return 'invalid'; end if;
 if not exists(select 1 from public.brands b join public.workspace_members m on m.workspace_id=b.workspace_id where b.id=p_brand and b.status<>'archived' and m.user_id=p_user and m.role in ('owner','admin')) then return 'unauthorized'; end if;
 select * into q from public.brandmind_crm_website_inquiries where brand_id=p_brand and id=p_inquiry for update;
 if not found or q.state<>'new' then return 'unavailable'; end if;
 if p_decision='dismiss' then
 update public.brandmind_crm_website_inquiries set state='dismissed',reviewed_by=p_user,reviewed_at=now() where id=q.id;
 return 'dismissed';
 end if;
 -- Serialize accepted submissions for a brand and avoid resurrecting opted-out contacts.
 perform 1 from public.brands where id=p_brand for update;
 select count(*) into matches from public.brandmind_crm_leads where brand_id=p_brand and lower(btrim(email))=q.email;
 if matches>1 then return 'review_required'; end if;
 select id into existing from public.brandmind_crm_leads where brand_id=p_brand and lower(btrim(email))=q.email limit 1;
 if existing is not null then
 if exists(select 1 from public.brandmind_crm_contact_events where brand_id=p_brand and lead_id=existing and kind='opt_out') then return 'opted_out'; end if;
 update public.brandmind_crm_website_inquiries set state='accepted',lead_id=existing,reviewed_by=p_user,reviewed_at=now() where id=q.id;
 return 'linked';
 end if;
 insert into public.brandmind_crm_leads(brand_id,contact_name,email,company,source,stage,notes,created_by)
 values(p_brand,q.contact_name,q.email,q.company,'website','new',q.message,p_user) returning id into new_lead;
 update public.brandmind_crm_website_inquiries set state='accepted',lead_id=new_lead,reviewed_by=p_user,reviewed_at=now() where id=q.id;
 return 'accepted';
end $$;
revoke all on function public.arstarcom_review_website_inquiry(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.arstarcom_review_website_inquiry(uuid,uuid,uuid,text) to service_role;
