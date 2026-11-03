-- Service-role-only schema drift guard for production health checks.
-- The API exposes only the boolean health result; missing object names stay server-side.

create or replace function public.brandmind_schema_health()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  with required_objects(name, present) as (
    values
      ('table:brands', to_regclass('public.brands') is not null),
      ('table:workspace_members', to_regclass('public.workspace_members') is not null),
      ('table:content_items', to_regclass('public.content_items') is not null),
      ('table:content_targets', to_regclass('public.content_targets') is not null),
      ('table:publishing_attempts', to_regclass('public.publishing_attempts') is not null),
      ('table:social_accounts', to_regclass('public.social_accounts') is not null),
      ('table:social_oauth_states', to_regclass('public.social_oauth_states') is not null),
      ('table:social_connection_candidates', to_regclass('public.social_connection_candidates') is not null),
      ('table:social_post_metrics', to_regclass('public.social_post_metrics') is not null),
      ('table:brandmind_learning_events', to_regclass('public.brandmind_learning_events') is not null),
      ('table:brandmind_learning_profiles', to_regclass('public.brandmind_learning_profiles') is not null),
      ('table:operational_events', to_regclass('public.operational_events') is not null),
      ('table:operational_heartbeats', to_regclass('public.operational_heartbeats') is not null),
      ('table:social_profile_snapshots', to_regclass('public.social_profile_snapshots') is not null),
      ('function:process_brandmind_learning_events(integer)', to_regprocedure('public.process_brandmind_learning_events(integer)') is not null),
      ('function:verify_brandmind_publishing_cron_token(text)', to_regprocedure('public.verify_brandmind_publishing_cron_token(text)') is not null),
      ('function:verify_brandmind_analytics_cron_token(text)', to_regprocedure('public.verify_brandmind_analytics_cron_token(text)') is not null),
      ('function:verify_brandmind_learning_cron_token(text)', to_regprocedure('public.verify_brandmind_learning_cron_token(text)') is not null)
  )
  select jsonb_build_object(
    'ok', coalesce(bool_and(present), false),
    'checked', count(*),
    'missing', coalesce(
      jsonb_agg(name order by name) filter (where not present),
      '[]'::jsonb
    )
  )
  from required_objects;
$function$;

revoke all on function public.brandmind_schema_health() from public, anon, authenticated;
grant execute on function public.brandmind_schema_health() to service_role;
