-- Use the existing analytics cron token held in Supabase Vault.
-- This worker imports account history in small batches without republishing content.
do $block$
declare existing_id bigint;
begin
 select jobid into existing_id from cron.job where jobname='brandmind-social-history-worker' limit 1;
 if existing_id is not null then perform cron.unschedule(existing_id); end if;
end $block$;
select cron.schedule(
 'brandmind-social-history-worker','*/15 * * * *',
 $job$ select net.http_post(
 url:='https://social-media-brandmind.vercel.app/api/social/post-archive/process',
 headers:=jsonb_build_object(
  'Content-Type','application/json',
  'Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='brandmind_analytics_cron_token')
 ),
 body:=jsonb_build_object('source','scheduled-history-import'),
 timeout_milliseconds:=60000
 ) as request_id; $job$
);