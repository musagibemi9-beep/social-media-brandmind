create or replace function public.merge_brandmind_count_json(
  current_counts jsonb,
  new_counts jsonb
)
returns jsonb
language sql
immutable
set search_path = public
as $$
  select coalesce(
    jsonb_object_agg(
      coalesce(old_counts.key, incoming.key),
      to_jsonb(
        coalesce(nullif(old_counts.value #>> '{}', '')::numeric, 0)
        + coalesce(nullif(incoming.value #>> '{}', '')::numeric, 0)
      )
    ),
    '{}'::jsonb
  )
  from jsonb_each(coalesce(current_counts, '{}'::jsonb)) as old_counts(key, value)
  full join jsonb_each(coalesce(new_counts, '{}'::jsonb)) as incoming(key, value)
    on old_counts.key = incoming.key;
$$;

create or replace function public.process_brandmind_learning_events(batch_limit integer default 200)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  event_ids uuid[];
  processed_count integer := 0;
  updated_brand_count integer := 0;
begin
  select array_agg(pending.id)
    into event_ids
  from (
    select id
    from public.brandmind_learning_events
    where processed_at is null
    order by created_at asc
    limit greatest(1, least(coalesce(batch_limit, 200), 500))
    for update skip locked
  ) as pending;

  if event_ids is null or cardinality(event_ids) = 0 then
    return jsonb_build_object('processed', 0, 'brandsUpdated', 0);
  end if;

  processed_count := cardinality(event_ids);

  with grouped as (
    select
      e.brand_id,
      (
        select coalesce(jsonb_object_agg(counts.event_type, counts.total), '{}'::jsonb)
        from (
          select event_type, count(*)::integer as total
          from public.brandmind_learning_events
          where id = any(event_ids) and brand_id = e.brand_id
          group by event_type
        ) as counts
      ) as event_counts,
      (
        select coalesce(jsonb_object_agg(counts.category, counts.total), '{}'::jsonb)
        from (
          select metadata ->> 'feedbackCategory' as category, count(*)::integer as total
          from public.brandmind_learning_events
          where id = any(event_ids)
            and brand_id = e.brand_id
            and nullif(trim(metadata ->> 'feedbackCategory'), '') is not null
          group by metadata ->> 'feedbackCategory'
        ) as counts
      ) as feedback_category_counts,
      (
        select coalesce(jsonb_object_agg(counts.platform, counts.total), '{}'::jsonb)
        from (
          select metadata ->> 'platform' as platform, count(*)::integer as total
          from public.brandmind_learning_events
          where id = any(event_ids)
            and brand_id = e.brand_id
            and nullif(trim(metadata ->> 'platform'), '') is not null
          group by metadata ->> 'platform'
        ) as counts
      ) as platform_counts,
      max(e.created_at) as last_event_at
    from public.brandmind_learning_events e
    where e.id = any(event_ids)
    group by e.brand_id
  ),
  saved as (
    insert into public.brandmind_learning_profiles (
      brand_id, event_counts, feedback_category_counts, platform_counts, last_event_at, updated_at
    )
    select brand_id, event_counts, feedback_category_counts, platform_counts, last_event_at, now()
    from grouped
    on conflict (brand_id) do update set
      event_counts = public.merge_brandmind_count_json(
        public.brandmind_learning_profiles.event_counts, excluded.event_counts
      ),
      feedback_category_counts = public.merge_brandmind_count_json(
        public.brandmind_learning_profiles.feedback_category_counts, excluded.feedback_category_counts
      ),
      platform_counts = public.merge_brandmind_count_json(
        public.brandmind_learning_profiles.platform_counts, excluded.platform_counts
      ),
      last_event_at = greatest(
        public.brandmind_learning_profiles.last_event_at, excluded.last_event_at
      ),
      updated_at = now()
    returning brand_id
  )
  select count(*)::integer into updated_brand_count from saved;

  update public.brandmind_learning_events
  set processed_at = now()
  where id = any(event_ids);

  return jsonb_build_object('processed', processed_count, 'brandsUpdated', updated_brand_count);
end;
$$;

revoke all on function public.merge_brandmind_count_json(jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.process_brandmind_learning_events(integer) from public, anon, authenticated;
grant execute on function public.merge_brandmind_count_json(jsonb, jsonb) to service_role;
grant execute on function public.process_brandmind_learning_events(integer) to service_role;
