create extension if not exists pg_cron;
create extension if not exists pg_net with schema net;

create or replace function public.verify_brandmind_account_health_cron_token(candidate_token text)
returns boolean
language sql
security definer
set search_path = ''
as $function$
  select candidate_token is not null
    and exists (
      select 1
      from vault.decrypted_secrets
      where name = 'brandmind_account_health_cron_token'
        and decrypted_secret = candidate_token
    );
$function$;

revoke all on function public.verify_brandmind_account_health_cron_token(text) from public, anon, authenticated;
grant execute on function public.verify_brandmind_account_health_cron_token(text) to service_role;

do $block$
begin
  if not exists (
    select 1 from vault.secrets where name = 'brandmind_account_health_cron_token'
  ) then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'brandmind_account_health_cron_token',
      'Bearer token used only by the BrandMind account health worker'
    );
  end if;
end
$block$;

do $block$
declare
  existing_job_id bigint;
begin
  select jobid into existing_job_id
  from cron.job
  where jobname = 'brandmind-account-health-worker'
  limit 1;

  if existing_job_id is not null then
    perform cron.unschedule(existing_job_id);
  end if;
end
$block$;

select cron.schedule(
  'brandmind-account-health-worker',
  '15 2 * * *',
  $job$
    select net.http_post(
      url := 'https://social-media-brandmind.vercel.app/api/social/accounts/health/process',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (
          select decrypted_secret
          from vault.decrypted_secrets
          where name = 'brandmind_account_health_cron_token'
        )
      ),
      body := jsonb_build_object('source', 'supabase-cron', 'requested_at', now()),
      timeout_milliseconds := 60000
    ) as request_id;
  $job$
);
