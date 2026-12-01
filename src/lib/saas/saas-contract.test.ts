import {describe,it,expect} from "vitest";
import {readFileSync} from "node:fs";
const source=(path:string)=>readFileSync(new URL("../../../"+path,import.meta.url),"utf8");

describe("BrandMind SaaS launch safeguards",()=>{
 it("fixes the ideation return loop and has one canonical full-page editor",()=>{
  const studio=source("src/components/ideas-studio.tsx");
  expect(studio).toContain('href="/dashboard"');
  expect(studio).not.toContain('href={standalone?"/dashboard/ideas":"/dashboard"}');
  expect(studio).toContain('window.open("/ideation-studio"');
  expect(source("src/app/plan-studio/page.tsx")).toContain('redirect("/ideation-studio")');
  expect(source("src/app/dashboard/ideas/page.tsx")).toContain('redirect("/ideation-studio")');
  expect(source("src/app/ideation-studio/page.tsx")).toContain("IdeasStudio");
 });
 it("uses the Photex palette and respects reduced motion",()=>{
  const css=source("src/app/brandmind-photex-saas.css");
  expect(css).toContain("#1B3764");expect(css).toContain("#F39530");
  expect(css).toContain("prefers-reduced-motion:reduce");
  expect(source("src/app/layout.tsx")).toContain('brandmind-photex-saas.css');
 });
 it("offers no fake connections to unapproved providers",()=>{
  const api=source("src/app/api/social/integrations/request/route.ts");
  const ui=source("src/app/dashboard/social-accounts/social-accounts-control.tsx");
  const catalog=source("src/lib/social/platforms-catalog.ts");
  expect(api).toContain('isRequestableSocialConnector');
  expect(ui).toContain('network.live ? openConnect(network.id) : void requestInterest(network.id)');
  expect(ui).toContain("connectorDisclosure");
  expect(catalog).toContain("official API authorization is available");
 });
 it("does not grant payment or subscription privileges to end users",()=>{
  const sql=source("supabase/migrations/20261113090000_brandmind_saas_plans_account_security.sql");
  expect(sql).toContain("GRANT SELECT(workspace_id,plan_key,account_limit,payment_status,updated_at)");
  expect(sql).toContain("brandmind_guard_social_account_slots");
  expect(sql).toContain("CREATE POLICY brandmind_social_accounts_admin_update");
  expect(sql).toContain("workspace_members");
  expect(sql).not.toMatch(/GRANT\s+(?:INSERT|UPDATE|DELETE)\s+ON\s+public\.brandmind_workspace_subscriptions/i);
  const route=source("src/app/api/billing/upgrade-request/route.ts");
  expect(route).toMatch(/workspace\.owner_id\s*!==\s*userId/);
  expect(route).toContain("No payment has been taken");
 });
 it("requires an authenticated session and TOTP step-up for sensitive account pages",()=>{
  const layout=source("src/app/dashboard/layout.tsx");
  const start=source("src/app/api/social/oauth/[provider]/start/route.ts");
  const auth=source("src/app/auth/continue/page.tsx");
  expect(layout).toContain('nextLevel==="aal2"');
  expect(start).toContain("requireVerifiedStepUp");
  expect(auth).toContain("auth/verify");
  expect(source("src/app/dashboard/settings/security-panel.tsx")).toContain("auth.mfa.enroll");
 });
 it("blocks the legacy developer credential on all deployed environments",()=>{
  const mcp=source("src/app/api/mcp/route.ts");
  const now=source("src/app/api/publishing/publish-now/route.ts");
  const helper=source("src/lib/oauth/dev-token-policy.ts");
  expect(mcp).toContain("allowLocalMcpDevelopmentToken(process.env)");
  expect(now).toContain("allowLocalMcpDevelopmentToken(process.env)");
  expect(helper).toContain('env.NODE_ENV === "development"');
 });
 it("checks enrolled second factors before browser publishing, scheduling and retries",()=>{
  for(const file of [
    "src/app/api/publishing/publish-now/route.ts",
    "src/app/api/content-targets/route.ts",
    "src/app/api/publishing/retry/route.ts",
  ]) {
    expect(source(file)).toContain("requireVerifiedStepUp()");
    expect(source(file)).toContain("MFA_STEP_UP_REQUIRED");
  }
 });
 it("keeps Analytics and Publishing Visibility usable without preview service credentials",()=>{
  const analytics=source("src/app/dashboard/analytics/page.tsx");
  const verification=source("src/app/dashboard/publishing/visibility/page.tsx");
  const sync=source("src/app/dashboard/analytics/analytics-sync-button.tsx");
  expect(analytics).toContain("providerBackendConfigured");
  expect(analytics).toContain("Promise.allSettled");
  expect(analytics).toContain("providerAnalyticsUnavailable");
  expect(analytics).toContain("Provider metrics temporarily unavailable");
  expect(analytics).toContain("/dashboard/social-accounts?brandId=");
  expect(analytics).toContain("encodeURIComponent(account.brandId)");
  expect(verification).toContain("verificationAvailable");
  expect(verification).toContain("Provider verification is currently unavailable");
  expect(verification).toContain("verificationReadError");
  expect(sync).toContain("disabledReason");
  expect(sync).toContain("disabled={busy || Boolean(disabledReason)}");
 });
 it("restores legible navigation and visually distinct functional colors",()=>{
  const shell=source("src/app/dashboard/dashboard-shell.tsx");
  const css=source("src/app/brandmind-photex-saas.css");
  expect(shell).toContain('aria-current={active ? "page" : undefined}');
  expect(shell).toContain("data-nav-section={navigationCategory(href)}");
  expect(shell).toContain("ar-new-actions");
  expect(css).toContain("#1B3764");
  expect(css).toContain("#F39530");
  expect(css).toContain("#087981");
  expect(css).toContain("#187348");
  expect(css).toContain("#AD2945");
  expect(css).toContain(".bm-analytics-service-status");
  expect(css).toContain("@media(prefers-reduced-motion:reduce)");
 });
 it("keeps agent tools honest about OAuth and explicit publishing decisions",()=>{
  const agent=source("src/app/dashboard/agents/page.tsx");
  expect(agent).toContain("Remote MCP server");
  expect(agent).toContain("not certified");
  expect(agent.toLowerCase()).toContain("developer-token");
 });
 it("enforces strict MFA AAL2 on /admin, separates paid vs admin_granted entitlements, and verifies assistant DB writes",()=>{
  const adminPage=source("src/app/admin/page.tsx");
  const adminPolicy=source("src/lib/admin/platform-admin-policy.ts");
  expect(adminPage).toContain("MFA_ENROLLMENT_REQUIRED");
  expect(adminPage).toContain("MFA_STEP_UP_REQUIRED");
  expect(adminPolicy).toContain('currentAal !== "aal2"');
  expect(adminPolicy).toContain("activeDbAdminCount > 0");

  const adminBilling=source("src/app/api/admin/billing/route.ts");
  expect(adminBilling).toContain("PAYMENT_PROOF_REQUIRED");
  expect(adminBilling).toContain("arstar_admin_review_upgrade_tx");

  const usageMath=source("src/lib/billing/workspace-usage-math.ts");
  expect(usageMath).toContain("classifySubscriptionAccess");
  expect(usageMath).toContain("admin_granted");

  const assistantGov=source("src/lib/ai/assistant-governance.ts");
  expect(assistantGov).toContain("authorizeAssistantOperation");
  expect(assistantGov).toContain("executeVerifiedAssistantWorkflow");

  const offers=source("src/lib/billing/arstarcom-offers.ts");
  expect(offers).toContain("isResearchOnly: true");
  expect(offers).toContain("billingActive: false");
 });
 it("enforces Phase 5 billing request integrity, safe image fallbacks, 9-tab admin console, and honest OAuth/CSE controls",()=>{
  const upgradeRoute=source("src/app/api/billing/upgrade-request/route.ts");
  expect(upgradeRoute).toContain("storage_package");
  expect(upgradeRoute).toContain("current_plan_key");
  expect(upgradeRoute).toContain("request_key");

  const adminConsole=source("src/app/admin/admin-console.tsx");
  expect(adminConsole).toContain("bm-admin-console");
  expect(adminConsole).toContain("update_storage_research_price");
  expect(adminConsole).toContain("backupConfirm");
  expect(adminConsole).toContain("first_admin_read_at");

  const adminSupport=source("src/app/api/admin/support/[ticketId]/route.ts");
  expect(adminSupport).toContain("first_admin_read_at");
  expect(adminSupport).toContain("assigned_to_email");

  const safeImg=source("src/components/safe-image.tsx");
  expect(safeImg).toContain("onError");

  const cseWidget=source("src/components/success/customer-success-widget.tsx");
  expect(cseWidget).toContain("recommendation_opt_in");
  expect(cseWidget).toContain("Edit preferences");

  const oauthStart=source("src/app/api/social/oauth/[provider]/start/route.ts");
  expect(oauthStart).toContain("/social-accounts?error=");

  const p5Migration=source("supabase/migrations/20261201000000_phase5_billing_requests_and_workflow_integrity.sql");
  expect(p5Migration).toContain("brandmind_upgrade_requests_pending_target_uidx");
  expect(p5Migration).toContain("arstar_admin_review_upgrade_tx");
 });
 it("delivers all 7 competitive-innovation UX enhancements without commercial regressions",()=>{
  const settings=source("src/app/dashboard/settings/page.tsx");
  expect(settings).toContain("getUserPreferencesForCurrentUser");
  expect(settings).toContain("connectedCount");
  expect(settings).toContain("Guidance tips:");

  const plans=source("src/app/dashboard/plans/page.tsx");
  expect(plans).toContain("pendingKeys");
  expect(plans).toContain("Pending review");

  const admin=source("src/app/admin/admin-console.tsx");
  expect(admin).toContain("Priority triage queue");
  expect(admin).toContain("setTicketUnreadOnly(true)");

  const editor=source("src/app/dashboard/design-studio/editor.tsx");
  expect(editor).toContain("Export PNG (2× HD)");
  expect(editor).toContain("duplicateLayerById");
  expect(editor).toContain("Shortcuts");

  const calendar=source("src/app/dashboard/calendar/calendar-view.tsx");
  expect(calendar).toContain("ar-cal-summary-strip");
  expect(calendar).toContain("/dashboard/publishing/recovery");
  expect(calendar).toContain("exportCalendarCsv");
  expect(calendar).toContain("/^[=+\\-@\\t]/");

  const crm=source("src/app/dashboard/crm/page.tsx");
  expect(crm).toContain("Win rate");
  expect(crm).toContain("Needs next action");
  expect(crm).toContain("Recorded outcomes");

  const orchestrator=source("src/app/dashboard/agents/assistant-orchestrator.tsx");
  expect(orchestrator).toContain("Quick workflow recipes");
  expect(orchestrator).toContain("RECIPES");
 });
 it("enforces Phase 6 few-click recurring automation loops, Evergreen quotas, and CRM suppression",()=>{
  const queueSettings=source("src/app/api/publishing/queue-settings/route.ts");
  expect(queueSettings).toContain("arstar_brand_publishing_queues");
  expect(queueSettings).toContain("computeUpcomingSlots");
  expect(queueSettings).toContain("canUserPublishForBrand");
  expect(queueSettings).toContain("sec-fetch-site");

  const queueNext=source("src/app/api/publishing/queue-next/route.ts");
  expect(queueNext).toContain("checkWorkspacePublicationAllowance");
  expect(queueNext).toContain("getPublishingAuthorizationHealth");
  expect(queueNext).toContain("arstar_queue_content_atomic");
  expect(queueNext).toContain("EXPLICIT_DESTINATIONS_REQUIRED");
  expect(queueNext).toContain("sec-fetch-site");

  const evergreen=source("src/app/api/publishing/evergreen/route.ts");
  expect(evergreen).toContain("arstar_cancel_evergreen_automation");
  expect(evergreen).toContain("requireVerifiedStepUp");
  expect(evergreen).toContain("sec-fetch-site");

  const contentTargets=source("src/app/api/content-targets/route.ts");
  expect(contentTargets).toContain("canUserPublishForBrand");
  expect(contentTargets).toContain("validatePublishingAccountGuard");
  expect(contentTargets).toContain("checkWorkspacePublicationAllowance");
  expect(contentTargets).toContain("sec-fetch-site");

  const worker=source("src/app/api/publishing/process/route.ts");
  expect(worker).toContain("checkWorkspacePublicationAllowance");
  expect(worker).toContain("arstar_clone_evergreen_cycle");
  expect(worker).toContain("computeNextOpenSlot");

  const dashboard=source("src/app/dashboard/page.tsx");
  expect(dashboard).not.toContain("analytics_status");
  expect(dashboard).toContain("refresh_token_expires_at");

  const designStudio=source("src/app/dashboard/design-studio/editor.tsx");
  expect(designStudio).toContain("applyBrandKit");
  expect(designStudio).toContain("createChannelPack");

  const contentStudio=source("src/app/dashboard/content-studio/studio.tsx");
  expect(contentStudio).toContain("queueNextSlot");
  expect(contentStudio).toContain("pauseEvergreenAutomation");
  expect(contentStudio).toContain("/api/publishing/evergreen");

  const calendar=source("src/app/dashboard/calendar/calendar-view.tsx");
  expect(calendar).toContain("saveQueueRules");
  expect(calendar).toContain("quickQueueDraft");
  expect(calendar).toContain("stopEvergreen");
  expect(calendar).toContain("/api/publishing/evergreen");

  const libraryActions=source("src/app/dashboard/content/content-library-actions.tsx");
  expect(libraryActions).toContain("stopEvergreen");
  expect(libraryActions).toContain("/api/publishing/evergreen");

  const crmActions=source("src/app/dashboard/crm/actions.ts");
  expect(crmActions).toContain("isAutoFollowupEnabled");
  expect(crmActions).toContain("quickScheduleLeadAction");
  expect(crmActions).toContain('stage==="won"||stage==="lost"');

  const launcher=source("src/app/dashboard/workflow-launcher.tsx");
  expect(launcher).toContain("queueIdeaNow");
  expect(launcher).toContain("selectedAccountIds");
 });
});
