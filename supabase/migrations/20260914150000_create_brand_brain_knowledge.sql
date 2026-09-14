alter table public.brand_knowledge
  add column if not exists review_status text;

update public.brand_knowledge
set review_status = case when approved then 'approved' else 'pending' end
where review_status is null;

alter table public.brand_knowledge
  alter column review_status set default 'pending',
  alter column review_status set not null;

alter table public.brand_knowledge
  drop constraint if exists brand_knowledge_source_type_check;

alter table public.brand_knowledge
  add constraint brand_knowledge_source_type_check
  check (source_type in ('manual','website','document','asset','research'));

alter table public.brand_knowledge
  drop constraint if exists brand_knowledge_review_status_check;

alter table public.brand_knowledge
  add constraint brand_knowledge_review_status_check
  check (review_status in ('approved','pending','rejected'));

create index if not exists brand_knowledge_review_status_idx
  on public.brand_knowledge(brand_id, review_status);
