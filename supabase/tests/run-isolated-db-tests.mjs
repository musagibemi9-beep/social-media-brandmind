import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const migrationsDir = join(root, "supabase", "migrations");
const testsDir = join(root, "supabase", "tests");
const rollbacksDir = join(root, "supabase", "rollbacks");

const bootstrapSql = `
CREATE SCHEMA IF NOT EXISTS auth;
CREATE SCHEMA IF NOT EXISTS storage;
CREATE SCHEMA IF NOT EXISTS vault;
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE SCHEMA IF NOT EXISTS cron;
CREATE SCHEMA IF NOT EXISTS net;

CREATE EXTENSION IF NOT EXISTS pgcrypto SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'supabase_admin') THEN CREATE ROLE supabase_admin NOLOGIN SUPERUSER; END IF;
END $$;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON SCHEMA auth, storage, extensions TO postgres, service_role;
GRANT USAGE ON SCHEMA auth, storage, extensions TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO service_role;

CREATE TABLE IF NOT EXISTS auth.users (
  instance_id uuid,
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  aud varchar(255),
  role varchar(255),
  email varchar(255) UNIQUE,
  encrypted_password varchar(255),
  email_confirmed_at timestamptz,
  invited_at timestamptz,
  confirmation_token varchar(255),
  confirmation_sent_at timestamptz,
  recovery_token varchar(255),
  recovery_sent_at timestamptz,
  email_change_token_new varchar(255),
  email_change varchar(255),
  email_change_sent_at timestamptz,
  last_sign_in_at timestamptz,
  raw_app_meta_data jsonb,
  raw_user_meta_data jsonb,
  is_super_admin boolean,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  phone text,
  phone_confirmed_at timestamptz,
  phone_change text,
  phone_change_token varchar(255),
  phone_change_sent_at timestamptz,
  confirmed_at timestamptz,
  email_change_token_current varchar(255),
  email_change_confirm_status smallint,
  banned_until timestamptz,
  reauthentication_token varchar(255),
  reauthentication_sent_at timestamptz,
  is_sso_user boolean NOT NULL DEFAULT false,
  deleted_at timestamptz,
  is_anonymous boolean NOT NULL DEFAULT false
);

CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT COALESCE(
    NULLIF(current_setting('request.jwt.claim.sub', true), ''),
    NULLIF((NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'), '')
  )::uuid;
$$;

CREATE OR REPLACE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
  SELECT COALESCE(
    NULLIF(current_setting('request.jwt.claim.role', true), ''),
    current_user::text
  );
$$;

CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
  SELECT COALESCE(
    NULLIF(current_setting('request.jwt.claims', true), '')::jsonb,
    '{}'::jsonb
  );
$$;

CREATE TABLE IF NOT EXISTS storage.buckets (
  id text PRIMARY KEY,
  name text NOT NULL UNIQUE,
  owner uuid,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  public boolean DEFAULT false,
  avif_autodetection boolean DEFAULT false,
  file_size_limit bigint,
  allowed_mime_types text[]
);

CREATE TABLE IF NOT EXISTS storage.objects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bucket_id text REFERENCES storage.buckets(id),
  name text,
  owner uuid,
  owner_id text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  last_accessed_at timestamptz DEFAULT now(),
  metadata jsonb,
  path_tokens text[]
);

ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION storage.foldername(name text)
RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
  SELECT (string_to_array(name, '/'))[1 : GREATEST(array_length(string_to_array(name, '/'), 1) - 1, 0)];
$$;

CREATE TABLE IF NOT EXISTS vault.secrets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text UNIQUE,
  description text,
  secret text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS vault.decrypted_secrets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text UNIQUE,
  description text,
  secret text,
  decrypted_secret text
);

CREATE OR REPLACE FUNCTION vault.create_secret(new_secret text, new_name text DEFAULT NULL, new_description text DEFAULT '')
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE v_id uuid := gen_random_uuid();
BEGIN
  INSERT INTO vault.secrets (id, name, description, secret) VALUES (v_id, new_name, new_description, new_secret);
  INSERT INTO vault.decrypted_secrets (id, name, description, secret, decrypted_secret) VALUES (v_id, new_name, new_description, new_secret, new_secret);
  RETURN v_id;
END $$;

CREATE TABLE IF NOT EXISTS cron.job (
  jobid bigserial PRIMARY KEY,
  schedule text,
  command text,
  nodename text DEFAULT 'localhost',
  nodeport integer DEFAULT 5432,
  database text DEFAULT 'postgres',
  username text DEFAULT 'postgres',
  active boolean DEFAULT true,
  jobname text UNIQUE
);

CREATE OR REPLACE FUNCTION cron.schedule(job_name text, schedule text, command text)
RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE v_id bigint;
BEGIN
  INSERT INTO cron.job (jobname, schedule, command)
  VALUES (job_name, schedule, command)
  ON CONFLICT (jobname) DO UPDATE SET schedule = EXCLUDED.schedule, command = EXCLUDED.command
  RETURNING jobid INTO v_id;
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION cron.unschedule(job_name text)
RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM cron.job WHERE jobname = job_name;
  RETURN FOUND;
END $$;

CREATE OR REPLACE FUNCTION cron.unschedule(job_id bigint)
RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM cron.job WHERE jobid = job_id;
  RETURN FOUND;
END $$;

CREATE OR REPLACE FUNCTION net.http_post(url text, body jsonb DEFAULT '{}'::jsonb, params jsonb DEFAULT '{}'::jsonb, headers jsonb DEFAULT '{}'::jsonb, timeout_milliseconds integer DEFAULT 5000)
RETURNS bigint LANGUAGE sql AS $$ SELECT 1::bigint; $$;

CREATE TABLE IF NOT EXISTS public.bluesky_oauth_sessions (
  did text PRIMARY KEY,
  session jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.bluesky_oauth_sessions ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.bluesky_oauth_states (
  id text PRIMARY KEY,
  state jsonb NOT NULL,
  expires_at timestamptz NOT NULL,
  brand_id uuid,
  user_id uuid
);
ALTER TABLE public.bluesky_oauth_states ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.oauth_clients (
  client_id text PRIMARY KEY,
  client_name text,
  redirect_uris text[] NOT NULL DEFAULT '{}'::text[],
  token_endpoint_auth_method text NOT NULL DEFAULT 'none',
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.oauth_clients ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.oauth_authorization_codes (
  code_hash text PRIMARY KEY,
  client_id text NOT NULL,
  redirect_uri text NOT NULL,
  user_id uuid NOT NULL,
  scope text NOT NULL,
  resource text NOT NULL,
  code_challenge text NOT NULL,
  code_challenge_method text NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.oauth_authorization_codes ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.verify_brandmind_publishing_cron_token(candidate_token text)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  SELECT candidate_token IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM vault.decrypted_secrets
      WHERE name = 'brandmind_publishing_cron_token' AND decrypted_secret = candidate_token
    );
$$;

CREATE OR REPLACE FUNCTION public.set_brand_identity_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE OR REPLACE FUNCTION public.set_content_items_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;
`;

const postCoreTablesSql = `
CREATE TABLE IF NOT EXISTS public.brand_brain_analysis_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  source_material text NOT NULL,
  result jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending',
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz
);
ALTER TABLE public.brand_brain_analysis_runs ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.content_learning_signals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  content_id uuid,
  platform text,
  signal_type text NOT NULL,
  signal_value numeric,
  confidence numeric,
  explanation text,
  evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.content_learning_signals ENABLE ROW LEVEL SECURITY;
CREATE POLICY content_learning_signals_workspace_read ON public.content_learning_signals
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM public.brands b JOIN public.workspace_members wm ON wm.workspace_id = b.workspace_id WHERE b.id = content_learning_signals.brand_id AND wm.user_id = auth.uid())
  );

CREATE TABLE IF NOT EXISTS public.social_post_metrics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  social_account_id uuid NOT NULL REFERENCES public.social_accounts(id) ON DELETE CASCADE,
  content_target_id uuid REFERENCES public.content_targets(id) ON DELETE SET NULL,
  provider_post_id text NOT NULL,
  metric_date date NOT NULL DEFAULT CURRENT_DATE,
  impressions bigint NOT NULL DEFAULT 0,
  reach bigint NOT NULL DEFAULT 0,
  likes bigint NOT NULL DEFAULT 0,
  comments bigint NOT NULL DEFAULT 0,
  shares bigint NOT NULL DEFAULT 0,
  saves bigint NOT NULL DEFAULT 0,
  clicks bigint NOT NULL DEFAULT 0,
  video_views bigint NOT NULL DEFAULT 0,
  engagement_rate numeric,
  raw jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.social_post_metrics ENABLE ROW LEVEL SECURITY;
CREATE POLICY social_post_metrics_workspace_read ON public.social_post_metrics
  FOR SELECT TO authenticated USING (
    EXISTS (SELECT 1 FROM public.social_accounts sa JOIN public.brands b ON b.id = sa.brand_id JOIN public.workspace_members wm ON wm.workspace_id = b.workspace_id WHERE sa.id = social_post_metrics.social_account_id AND wm.user_id = auth.uid())
  );
`;

function sanitizeMigrationSql(filename, sql) {
  // Supabase cron migrations schedule pg_cron / pg_net jobs guarded by cron schema or Vault lookups.
  // In PGlite isolated WASM mode, pg_cron/vault background HTTP calls are stubbed above;
  // skip CREATE EXTENSION statements for pg_cron/pg_net/supabase_vault that require host shared libraries.
  return sql
    .replace(/CREATE\s+EXTENSION\s+IF\s+NOT\s+EXISTS\s+(?:pg_cron|pg_net|supabase_vault)[^;]*;/gi, "-- [pglite-stubbed extension]")
    .replace(/ALTER\s+DATABASE\s+postgres[^;]*;/gi, "-- [pglite-stubbed alter database]")
    .replace(/SELECT\s+cron\.unschedule\([^)]*\)\s*;/gi, "SELECT true;");
}

async function run() {
  const db = await PGlite.create({ extensions: { pgcrypto } });
  await db.exec(bootstrapSql);

  const migrationFiles = readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  for (const file of migrationFiles) {
    const raw = readFileSync(join(migrationsDir, file), "utf8");
    const sql = sanitizeMigrationSql(file, raw);
    try {
      await db.exec(sql);
      if (file === "20260915003000_content_targets_and_publishing_attempts.sql") {
        await db.exec(postCoreTablesSql);
      }
    } catch (err) {
      throw new Error(`Migration failed [${file}]: ${err.message}`);
    }
  }
  console.log(`[db-test] Applied ${migrationFiles.length} migrations cleanly.`);

  // Seed 2 synthetic auth users + 3 synthetic social_accounts for legacy 20261103 regression fixtures.
  const seedSql = `
  DO $$
  DECLARE
    v_u1 uuid := '11111111-1111-4111-8111-111111111111';
    v_u2 uuid := '22222222-2222-4222-8222-222222222222';
    v_b1 uuid;
    v_b2 uuid;
  BEGIN
    INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
    VALUES
      (v_u1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'seed1@synthetic.invalid', '', '{"provider":"email","providers":["email"]}'::jsonb, '{"display_name":"Seed One"}'::jsonb, now(), now()),
      (v_u2, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'seed2@synthetic.invalid', '', '{"provider":"email","providers":["email"]}'::jsonb, '{"display_name":"Seed Two"}'::jsonb, now(), now());

    SELECT b.id INTO v_b1 FROM public.brands b JOIN public.workspace_members wm ON wm.workspace_id = b.workspace_id WHERE wm.user_id = v_u1 LIMIT 1;
    SELECT b.id INTO v_b2 FROM public.brands b JOIN public.workspace_members wm ON wm.workspace_id = b.workspace_id WHERE wm.user_id = v_u2 LIMIT 1;

    INSERT INTO public.social_accounts (brand_id, platform, provider_account_id, account_name, username, status)
    VALUES
      (v_b1, 'facebook', 'fb-seed-1', 'Seed FB', 'seedfb', 'connected'),
      (v_b1, 'bluesky', 'did:plc:seedbsky1', 'Seed Bsky', 'seed.bsky.social', 'connected'),
      (v_b2, 'linkedin', 'li-seed-2', 'Seed LI', 'seedli', 'connected');
  END $$;
  `;
  await db.exec(seedSql);

  // Run all SQL regression suites (each rolls back its own fixture mutations).
  const testFiles = readdirSync(testsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  for (const file of testFiles) {
    const sql = readFileSync(join(testsDir, file), "utf8");
    const res = await db.exec(sql);
    const passMsg = res
      .flatMap((r) => r.rows ?? [])
      .map((row) => Object.values(row).join(" "))
      .filter(Boolean)
      .join(" | ");
    console.log(`[db-test] PASS ${file}: ${passMsg || "ok"}`);
  }

  // Verify RLS enabled on all core public tables before rollback drill.
  const rlsRes = await db.query(`
    SELECT c.relname
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity
    ORDER BY c.relname;
  `);
  if (rlsRes.rows.length > 0) {
    throw new Error(`Tables missing RLS: ${rlsRes.rows.map((r) => r.relname).join(", ")}`);
  }
  console.log("[db-test] PASS: 100% of public base tables have Row-Level Security enabled.");

  // Full rollback + re-apply drill on the hardened migrations (20261129140000 -> 20261129120000 -> re-apply -> re-test).
  const rollbackFiles = readdirSync(rollbacksDir)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .reverse();

  for (const file of rollbackFiles) {
    const sql = readFileSync(join(rollbacksDir, file), "utf8");
    await db.exec(sql);
    console.log(`[db-test] PASS rollback executed ${file}`);
  }

  const rollbackResidue = await db.query(`
    SELECT signature
    FROM unnest(ARRAY[
      'public.arstar_convert_whatsapp_to_lead(uuid,uuid,uuid,text,text)',
      'public.arstar_promote_idea_to_draft(uuid,uuid,uuid)',
      'public.arstar_workspace_storage_bytes(uuid)',
      'public.arstar_increment_public_page_view(text,text,text)',
      'public.prepare_immediate_publishing_targets(uuid,uuid[],jsonb)',
      'public.update_editable_content_item(uuid,uuid,uuid,jsonb)',
      'public.delete_safe_content_item(uuid,uuid)',
      'public.reset_content_draft_if_no_targets(uuid)',
      'public.arstar_cleanup_stale_auth_and_discovery()',
      'public.arstar_reserve_storage(uuid,uuid,text,bigint,integer)',
      'public.arstar_release_storage_reservation(uuid)',
      'public.arstar_brand_account_limit(uuid)',
      'public.arstar_reserve_publication_slots(uuid,uuid[],uuid,integer)',
      'public.arstar_settle_publication_reservation(uuid,uuid,text)',
      'public.arstar_acquire_media_delete_lock(uuid,uuid,uuid,text,integer)',
      'public.arstar_release_media_lock(uuid)',
      'public.arstar_admin_overview_stats()',
      'public.arstar_admin_review_upgrade_tx(uuid,text,uuid,text,text,boolean,text,text,text)',
      'public.arstar_admin_set_subscription_tx(uuid,text,uuid,text,text,text,integer,jsonb,text,text,text)',
      'public.arstar_admin_grant_extension_tx(uuid,text,uuid,text,integer,integer,text,uuid,text,text,text,text)',
      'public.arstar_admin_revoke_extension_tx(uuid,text,uuid,text,text,text)',
      'public.arstar_admin_resolve_complaint_tx(uuid,text,uuid,text,text,text,text,text)',
      'public.arstar_admin_manage_restriction_tx(uuid,text,text,uuid,text,uuid,text,text,text)',
      'public.arstar_admin_set_platform_admin_tx(uuid,text,text,uuid,text,text,text,text)',
      'public.arstar_admin_update_ticket_tx(uuid,text,uuid,text,text,uuid,boolean,text,boolean,text,boolean,text,text,text)',
      'public.arstar_admin_reply_ticket_tx(uuid,text,uuid,text,boolean,text,text,text,text)',
      'public.arstar_admin_upsert_storage_research_tx(uuid,text,text,integer,text,text,text,text)',
      'public.arstar_queue_content_atomic(uuid,uuid,uuid,jsonb,uuid[],timestamptz[],boolean,integer,integer)',
      'public.arstar_clone_evergreen_cycle(uuid,timestamptz[],integer)',
      'public.arstar_cancel_evergreen_automation(uuid,uuid,boolean)'
    ]) AS signatures(signature)
    WHERE to_regprocedure(signature) IS NOT NULL
  `);
  if (rollbackResidue.rows.length > 0) {
    throw new Error(`Rollback left newly introduced RPCs: ${rollbackResidue.rows.map((r) => r.signature).join(", ")}`);
  }
  console.log("[db-test] PASS: all newly introduced RPC signatures removed after rollback.");

  const reapplyTargets = migrationFiles.filter((f) => f.startsWith("202611291") || f.startsWith("202611301") || f.startsWith("202612"));
  if (!reapplyTargets.includes("20261130122212_brand_level_quotas_storage_reservations_and_entitlement_audit.sql")) {
    throw new Error("Expected migration 20261130122212_brand_level_quotas_storage_reservations_and_entitlement_audit.sql in supabase/migrations.");
  }
  for (const file of reapplyTargets) {
    const raw = readFileSync(join(migrationsDir, file), "utf8");
    await db.exec(sanitizeMigrationSql(file, raw));
    console.log(`[db-test] PASS re-applied ${file}`);
  }

  for (const file of testFiles.filter((f) => f.startsWith("20261129_") || f.startsWith("20261130_") || f.startsWith("2026120"))) {
    const sql = readFileSync(join(testsDir, file), "utf8");
    await db.exec(sql);
    console.log(`[db-test] PASS post-rollback-reapply ${file}`);
  }

  await db.close();
}

run().catch((err) => {
  console.error("[db-test] FAILED:", err);
  process.exit(1);
});
