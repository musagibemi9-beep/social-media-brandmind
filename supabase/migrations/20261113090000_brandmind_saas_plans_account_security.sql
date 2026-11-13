-- BrandMind SaaS alpha: owner-governed plans, integration requests and least-privilege social connections.
-- No payments are collected by this migration. Paid entitlements require a verified server-side billing webhook.
CREATE TABLE IF NOT EXISTS public.brandmind_workspace_subscriptions (
  workspace_id uuid PRIMARY KEY REFERENCES public.workspaces(id) ON DELETE CASCADE,
  plan_key text NOT NULL DEFAULT 'free' CHECK (plan_key IN ('free','creator','studio','legacy')),
  account_limit integer NOT NULL DEFAULT 3 CHECK (account_limit BETWEEN 1 AND 100),
  payment_status text NOT NULL DEFAULT 'not_configured'
    CHECK (payment_status IN ('not_configured','pending','active','past_due','cancelled')),
  provider text,
  provider_customer_id text,
  provider_subscription_id text,
  current_period_ends_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.brandmind_workspace_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.brandmind_workspace_subscriptions FROM anon,authenticated;
-- Members only see their workspace plan, never provider customer IDs or billing identifiers.
GRANT SELECT(workspace_id,plan_key,account_limit,payment_status,updated_at)
  ON public.brandmind_workspace_subscriptions TO authenticated;
DROP POLICY IF EXISTS brandmind_subscription_workspace_read ON public.brandmind_workspace_subscriptions;
CREATE POLICY brandmind_subscription_workspace_read ON public.brandmind_workspace_subscriptions
  FOR SELECT TO authenticated USING (
    EXISTS(SELECT 1 FROM public.workspace_members wm
      WHERE wm.workspace_id=brandmind_workspace_subscriptions.workspace_id
      AND wm.user_id=(SELECT auth.uid()))
  );
-- Preserve all existing connected accounts and normal reconnects during rollout.
-- New workspaces with no subscription row default to 3 slots; existing workspaces
-- are grandfathered until merchant verification and migration to real billing.
INSERT INTO public.brandmind_workspace_subscriptions(workspace_id,plan_key,account_limit,payment_status)
SELECT w.id,'legacy',GREATEST(8,
  (SELECT count(*)::integer FROM public.brands b
    JOIN public.social_accounts sa ON sa.brand_id=b.id
    WHERE b.workspace_id=w.id AND COALESCE(sa.metadata->>'brandmindArchived','false')<>'true')+2
),'not_configured' FROM public.workspaces w
ON CONFLICT (workspace_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.brandmind_guard_social_account_slots()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_workspace uuid;
  v_limit integer;
  v_count integer;
BEGIN
  IF COALESCE(NEW.metadata->>'brandmindArchived','false')='true' THEN RETURN NEW; END IF;
  IF TG_OP='UPDATE'
     AND NEW.brand_id=OLD.brand_id
     AND COALESCE(NEW.metadata->>'brandmindArchived','false')=
         COALESCE(OLD.metadata->>'brandmindArchived','false')
  THEN RETURN NEW; END IF;
  IF TG_OP='INSERT' AND EXISTS(
    SELECT 1 FROM public.social_accounts sa WHERE sa.brand_id=NEW.brand_id
    AND sa.platform=NEW.platform AND sa.provider_account_id=NEW.provider_account_id
  ) THEN RETURN NEW; END IF;
  SELECT b.workspace_id INTO v_workspace FROM public.brands b WHERE b.id=NEW.brand_id;
  IF v_workspace IS NULL THEN RAISE EXCEPTION 'Unknown workspace for social destination' USING ERRCODE='23503'; END IF;
  -- Serialize concurrent connect callbacks against the same workspace.
  PERFORM 1 FROM public.workspaces w WHERE w.id=v_workspace FOR UPDATE;
  SELECT s.account_limit INTO v_limit
    FROM public.brandmind_workspace_subscriptions s WHERE s.workspace_id=v_workspace;
  v_limit:=COALESCE(v_limit,3);
  SELECT count(*)::integer INTO v_count
    FROM public.social_accounts sa JOIN public.brands b ON sa.brand_id=b.id
    WHERE b.workspace_id=v_workspace
    AND COALESCE(sa.metadata->>'brandmindArchived','false')<>'true'
    AND (TG_OP='INSERT' OR sa.id<>NEW.id);
  IF v_count>=v_limit THEN
    RAISE EXCEPTION 'Social account limit reached for this workspace (%, plan limit %). Review plans before connecting more.',v_count,v_limit USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS brandmind_social_account_slot_guard ON public.social_accounts;
CREATE TRIGGER brandmind_social_account_slot_guard BEFORE INSERT OR UPDATE OF brand_id,metadata
ON public.social_accounts FOR EACH ROW EXECUTE FUNCTION public.brandmind_guard_social_account_slots();
REVOKE EXECUTE ON FUNCTION public.brandmind_guard_social_account_slots() FROM PUBLIC,anon,authenticated;

CREATE TABLE IF NOT EXISTS public.brandmind_integration_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id uuid NOT NULL REFERENCES public.brands(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  platform text NOT NULL CHECK(platform IN ('pinterest','threads','youtube','reddit','snapchat','mastodon','telegram','google_business')),
  note text CHECK(length(note)<=200),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (brand_id,user_id,platform)
);
ALTER TABLE public.brandmind_integration_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.brandmind_integration_requests FROM anon,authenticated;
GRANT SELECT,INSERT ON public.brandmind_integration_requests TO authenticated;
DROP POLICY IF EXISTS brandmind_integration_request_read ON public.brandmind_integration_requests;
CREATE POLICY brandmind_integration_request_read ON public.brandmind_integration_requests FOR SELECT TO authenticated
USING (user_id=(SELECT auth.uid()) AND EXISTS(
  SELECT 1 FROM public.brands b JOIN public.workspace_members wm ON wm.workspace_id=b.workspace_id
  WHERE b.id=brand_id AND wm.user_id=(SELECT auth.uid())
));
DROP POLICY IF EXISTS brandmind_integration_request_insert ON public.brandmind_integration_requests;
CREATE POLICY brandmind_integration_request_insert ON public.brandmind_integration_requests FOR INSERT TO authenticated
WITH CHECK (user_id=(SELECT auth.uid()) AND EXISTS(
  SELECT 1 FROM public.brands b JOIN public.workspace_members wm ON wm.workspace_id=b.workspace_id
  WHERE b.id=brand_id AND wm.user_id=(SELECT auth.uid())
));

CREATE TABLE IF NOT EXISTS public.brandmind_upgrade_requests(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_key text NOT NULL CHECK (plan_key IN ('creator','studio')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id,user_id,plan_key)
);
ALTER TABLE public.brandmind_upgrade_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.brandmind_upgrade_requests FROM anon,authenticated;
GRANT SELECT,INSERT ON public.brandmind_upgrade_requests TO authenticated;
DROP POLICY IF EXISTS brandmind_upgrade_request_select ON public.brandmind_upgrade_requests;
CREATE POLICY brandmind_upgrade_request_select ON public.brandmind_upgrade_requests FOR SELECT TO authenticated
USING (user_id=(SELECT auth.uid()) AND EXISTS(
  SELECT 1 FROM public.workspaces w WHERE w.id=workspace_id AND w.owner_id=(SELECT auth.uid())
));
DROP POLICY IF EXISTS brandmind_upgrade_request_insert ON public.brandmind_upgrade_requests;
CREATE POLICY brandmind_upgrade_request_insert ON public.brandmind_upgrade_requests FOR INSERT TO authenticated
WITH CHECK (user_id=(SELECT auth.uid()) AND EXISTS(
  SELECT 1 FROM public.workspaces w WHERE w.id=workspace_id AND w.owner_id=(SELECT auth.uid())
));
-- Only workspace owners/admins may mutate stored OAuth destinations.
DROP POLICY IF EXISTS social_accounts_workspace_write ON public.social_accounts;
DROP POLICY IF EXISTS brandmind_social_accounts_workspace_select ON public.social_accounts;
CREATE POLICY brandmind_social_accounts_workspace_select ON public.social_accounts
FOR SELECT TO authenticated USING(EXISTS(
 SELECT 1 FROM public.brands b JOIN public.workspace_members wm ON wm.workspace_id=b.workspace_id
 WHERE b.id=social_accounts.brand_id AND wm.user_id=(SELECT auth.uid())
));
DROP POLICY IF EXISTS brandmind_social_accounts_admin_insert ON public.social_accounts;
CREATE POLICY brandmind_social_accounts_admin_insert ON public.social_accounts FOR INSERT TO authenticated
WITH CHECK(EXISTS(
 SELECT 1 FROM public.brands b JOIN public.workspace_members wm ON wm.workspace_id=b.workspace_id
 WHERE b.id=social_accounts.brand_id AND wm.user_id=(SELECT auth.uid()) AND wm.role IN ('owner','admin')
));
DROP POLICY IF EXISTS brandmind_social_accounts_admin_update ON public.social_accounts;
CREATE POLICY brandmind_social_accounts_admin_update ON public.social_accounts FOR UPDATE TO authenticated
USING(EXISTS(
 SELECT 1 FROM public.brands b JOIN public.workspace_members wm ON wm.workspace_id=b.workspace_id
 WHERE b.id=social_accounts.brand_id AND wm.user_id=(SELECT auth.uid()) AND wm.role IN ('owner','admin')
))
WITH CHECK(EXISTS(
 SELECT 1 FROM public.brands b JOIN public.workspace_members wm ON wm.workspace_id=b.workspace_id
 WHERE b.id=social_accounts.brand_id AND wm.user_id=(SELECT auth.uid()) AND wm.role IN ('owner','admin')
));
DROP POLICY IF EXISTS brandmind_social_accounts_admin_delete ON public.social_accounts;
CREATE POLICY brandmind_social_accounts_admin_delete ON public.social_accounts FOR DELETE TO authenticated
USING(EXISTS(
 SELECT 1 FROM public.brands b JOIN public.workspace_members wm ON wm.workspace_id=b.workspace_id
 WHERE b.id=social_accounts.brand_id AND wm.user_id=(SELECT auth.uid()) AND wm.role IN ('owner','admin')
));
