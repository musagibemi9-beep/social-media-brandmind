import http from "node:http";
import crypto from "node:crypto";

const JWT_SECRET = "synthetic-e2e-jwt-secret-must-be-at-least-32-bytes-long";

export const SYNTHETIC_USER_ID = "00000000-0000-4000-8000-000000000001";
export const SYNTHETIC_WORKSPACE_ID = "10000000-0000-4000-8000-000000000001";
export const SYNTHETIC_BRAND_1_ID = "20000000-0000-4000-8000-000000000001";
export const SYNTHETIC_BRAND_2_ID = "20000000-0000-4000-8000-000000000002";
export const SYNTHETIC_ACCOUNT_IG_ID = "30000000-0000-4000-8000-000000000001";
export const SYNTHETIC_ACCOUNT_LI_ID = "30000000-0000-4000-8000-000000000002";
export const SYNTHETIC_ACCOUNT_BS_ID = "30000000-0000-4000-8000-000000000003";
export const SYNTHETIC_ACCOUNT_X_ID = "30000000-0000-4000-8000-000000000004";
export const SYNTHETIC_CONTENT_1_ID = "40000000-0000-4000-8000-000000000001";
export const SYNTHETIC_CONTENT_2_ID = "40000000-0000-4000-8000-000000000002";
export const SYNTHETIC_CONTENT_3_ID = "40000000-0000-4000-8000-000000000003";
export const SYNTHETIC_TARGET_1_ID = "50000000-0000-4000-8000-000000000001";
export const SYNTHETIC_TARGET_2_ID = "50000000-0000-4000-8000-000000000002";
export const SYNTHETIC_TARGET_3_ID = "50000000-0000-4000-8000-000000000003";
export const SYNTHETIC_LEAD_1_ID = "60000000-0000-4000-8000-000000000001";
export const SYNTHETIC_WA_CONV_1_ID = "70000000-0000-4000-8000-000000000001";

function b64u(input) {
  return Buffer.from(input).toString("base64url");
}

function signJwt(payload) {
  const header = b64u(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64u(JSON.stringify(payload));
  const sig = crypto
    .createHmac("sha256", JWT_SECRET)
    .update(`${header}.${body}`)
    .digest("base64url");
  return `${header}.${body}.${sig}`;
}

export function createSyntheticUser() {
  return {
    id: SYNTHETIC_USER_ID,
    aud: "authenticated",
    role: "authenticated",
    email: "synthetic@brandmind.test",
    email_confirmed_at: "2026-10-01T08:00:00Z",
    phone: "",
    confirmed_at: "2026-10-01T08:00:00Z",
    last_sign_in_at: "2026-11-29T08:00:00Z",
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: {
      arstar_onboarding_segment: "business",
      arstar_onboarding_complete: true,
      arstar_profile_role: "brand_manager",
      arstar_profile_tools: ["canva", "sheets"],
      arstar_profile_count: "2-5",
      arstar_profile_channels: ["Instagram", "LinkedIn", "Bluesky"],
      arstar_profile_goals: ["publish", "grow"],
    },
    factors: [
      {
        id: "f0000000-0000-4000-8000-000000000001",
        factor_type: "totp",
        status: "verified",
        friendly_name: "Authenticator",
        created_at: "2026-10-01T08:00:00Z",
        updated_at: "2026-10-01T08:00:00Z",
      },
    ],
    created_at: "2026-10-01T08:00:00Z",
    updated_at: "2026-11-29T08:00:00Z",
  };
}

function buildSeedDb() {
  const now = new Date("2026-11-29T10:00:00Z").getTime();
  const isoOffset = (hours) => new Date(now + hours * 3600_000).toISOString();
  const tinyPngDataUrl =
    "data:image/svg+xml;utf8," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300"><rect width="400" height="300" fill="#0F52BA"/><circle cx="310" cy="70" r="90" fill="#D4A63A" opacity="0.9"/><rect x="36" y="190" width="210" height="16" rx="8" fill="#FFFFFF" opacity="0.9"/><rect x="36" y="220" width="140" height="12" rx="6" fill="#FFFFFF" opacity="0.6"/></svg>`,
    );

  return {
    workspaces: [
      {
        id: SYNTHETIC_WORKSPACE_ID,
        name: "Arstar Synthetic Studio",
        slug: "arstar-synthetic-studio",
        owner_id: SYNTHETIC_USER_ID,
        is_internal_test: true,
        created_at: "2026-10-01T08:00:00Z",
      },
    ],
    workspace_members: [
      {
        id: "11000000-0000-4000-8000-000000000001",
        workspace_id: SYNTHETIC_WORKSPACE_ID,
        user_id: SYNTHETIC_USER_ID,
        role: "owner",
        created_at: "2026-10-01T08:00:00Z",
      },
    ],
    brands: [
      {
        id: SYNTHETIC_BRAND_1_ID,
        workspace_id: SYNTHETIC_WORKSPACE_ID,
        name: "Photex Studio",
        slug: "photex-studio",
        status: "active",
        website_url: "https://example.com/photex",
        mission: "Design editorial social visuals and clear product launches.",
        vision: "Consistent creative operations across every social channel.",
        audience: "Founders, marketing leads, and independent studios.",
        positioning: "Editorial clarity meets fast campaign production.",
        tone_of_voice: "Crisp, practical, authoritative.",
        values: ["Clarity", "Craft", "Reliability"],
        content_pillars: ["Product Craft", "Behind the Scenes", "Customer Outcomes"],
        preferred_vocabulary: ["Editorial", "Clarity"],
        prohibited_vocabulary: ["Guaranteed viral"],
        created_by: SYNTHETIC_USER_ID,
        created_at: "2026-10-02T09:00:00Z",
      },
      {
        id: SYNTHETIC_BRAND_2_ID,
        workspace_id: SYNTHETIC_WORKSPACE_ID,
        name: "Kola Roasters",
        slug: "kola-roasters",
        status: "active",
        website_url: "https://example.com/kola",
        mission: "Single-origin specialty coffee roasted fresh weekly.",
        vision: "Direct farm partnerships across East Africa.",
        audience: "Specialty coffee drinkers and hospitality buyers.",
        positioning: "Traceable East African micro-lots.",
        tone_of_voice: "Warm, grounded, transparent.",
        values: ["Traceability", "Quality"],
        content_pillars: ["Roast Notes", "Harvest Stories"],
        preferred_vocabulary: ["Single-origin", "Traceable"],
        prohibited_vocabulary: [],
        created_by: SYNTHETIC_USER_ID,
        created_at: "2026-10-03T09:00:00Z",
      },
    ],
    brand_identity: [
      {
        id: "21000000-0000-4000-8000-000000000001",
        brand_id: SYNTHETIC_BRAND_1_ID,
        primary_color: "#0F52BA",
        secondary_color: "#D4A63A",
        accent_color: "#111111",
        background_color: "#FFFFFF",
        text_color: "#15171B",
        heading_font: "Manrope",
        body_font: "Roboto",
        visual_style: "Editorial sapphire and gold",
        imagery_rules: "Authentic product and studio visuals.",
        logo_rules: "Preserve clear margin around brand mark.",
        logo_url: tinyPngDataUrl,
        review_status: "approved",
        updated_at: "2026-11-28T09:00:00Z",
      },
    ],
    brand_knowledge: [
      {
        id: "22000000-0000-4000-8000-000000000001",
        brand_id: SYNTHETIC_BRAND_1_ID,
        title: "Q4 Launch Positioning",
        category: "positioning",
        knowledge_type: "positioning",
        source_type: "manual",
        source_url: null,
        content: "Lead every post with one concrete visual outcome before listing specifications.",
        approved: true,
        review_status: "approved",
        version_no: 1,
        deleted_at: null,
        metadata: {},
        updated_at: "2026-11-25T10:00:00Z",
        created_at: "2026-11-25T10:00:00Z",
      },
    ],
    brand_knowledge_versions: [],
    profiles: [
      {
        id: SYNTHETIC_USER_ID,
        email: "synthetic@brandmind.test",
        display_name: "Arstar Synthetic Lead",
        created_at: "2026-10-01T08:00:00Z",
        updated_at: "2026-11-29T08:00:00Z",
      },
    ],
    brand_discovery_runs: [],
    brand_discovery_findings: [],
    brand_brain_analysis_runs: [],
    brand_assets: [
      {
        id: "23000000-0000-4000-8000-000000000001",
        brand_id: SYNTHETIC_BRAND_1_ID,
        name: "Brand Cover Banner",
        file_url: tinyPngDataUrl,
        mime_type: "image/svg+xml",
        size_bytes: 512,
        created_at: "2026-11-20T10:00:00Z",
      },
    ],
    content_drafts: [],
    social_connection_candidates: [],
    social_oauth_states: [],
    arstar_canva_connections: [],
    arstar_drive_connections: [],
    arstar_onedrive_connections: [],
    brandmind_whatsapp_connection_secrets: [],
    brandmind_whatsapp_inbound_events: [],
    brandmind_whatsapp_signup_sessions: [],
    social_accounts: [
      {
        id: SYNTHETIC_ACCOUNT_IG_ID,
        brand_id: SYNTHETIC_BRAND_1_ID,
        platform: "instagram",
        provider_account_id: "ig-synthetic-01",
        account_name: "Photex Studio",
        username: "@photex.studio",
        profile_url: "https://instagram.com/photex.studio",
        status: "connected",
        analytics_status: "ready",
        analytics_message: null,
        analytics_scopes: ["instagram_basic", "instagram_manage_insights"],
        scopes: ["instagram_basic", "instagram_content_publish", "instagram_manage_insights"],
        last_analytics_sync_at: isoOffset(-4),
        last_error: null,
        token_expires_at: isoOffset(720),
        refresh_token_encrypted: null,
        refresh_token_expires_at: null,
        metadata: {},
        created_at: "2026-10-05T10:00:00Z",
      },
      {
        id: SYNTHETIC_ACCOUNT_LI_ID,
        brand_id: SYNTHETIC_BRAND_1_ID,
        platform: "linkedin",
        provider_account_id: "li-synthetic-02",
        account_name: "Photex Creative Ops",
        username: "photex-creative",
        profile_url: "https://linkedin.com/company/photex-creative",
        status: "connected",
        analytics_status: "permission_required",
        analytics_message: "Additional LinkedIn permission needed for profile analytics.",
        analytics_scopes: ["w_member_social"],
        scopes: ["w_member_social", "openid", "profile"],
        last_analytics_sync_at: null,
        last_error: null,
        token_expires_at: isoOffset(500),
        refresh_token_encrypted: "enc",
        refresh_token_expires_at: isoOffset(2000),
        metadata: {},
        created_at: "2026-10-06T10:00:00Z",
      },
      {
        id: SYNTHETIC_ACCOUNT_BS_ID,
        brand_id: SYNTHETIC_BRAND_1_ID,
        platform: "bluesky",
        provider_account_id: "did:plc:syntheticbsky",
        account_name: "Photex Studio",
        username: "photex.bsky.social",
        profile_url: "https://bsky.app/profile/photex.bsky.social",
        status: "connected",
        analytics_status: "ready",
        analytics_message: null,
        analytics_scopes: ["atproto"],
        scopes: ["atproto"],
        last_analytics_sync_at: isoOffset(-2),
        last_error: null,
        token_expires_at: isoOffset(100),
        refresh_token_encrypted: "enc",
        refresh_token_expires_at: isoOffset(500),
        metadata: {},
        created_at: "2026-10-07T10:00:00Z",
      },
      {
        id: SYNTHETIC_ACCOUNT_X_ID,
        brand_id: SYNTHETIC_BRAND_2_ID,
        platform: "x",
        provider_account_id: "x-synthetic-04",
        account_name: "Kola Roasters",
        username: "@kolaroasters",
        profile_url: "https://x.com/kolaroasters",
        status: "reconnect_required",
        analytics_status: "error",
        analytics_message: "Token expired",
        analytics_scopes: [],
        scopes: [],
        last_analytics_sync_at: null,
        last_error: "OAuth token expired — reconnect account.",
        token_expires_at: isoOffset(-24),
        refresh_token_encrypted: null,
        refresh_token_expires_at: null,
        metadata: {},
        created_at: "2026-10-08T10:00:00Z",
      },
    ],
    arstar_provider_capabilities: [
      { platform: "instagram", status: "live", publishing: true, analytics: true, inbox: false, note: "Meta IG Graph API live" },
      { platform: "facebook", status: "live", publishing: true, analytics: true, inbox: false, note: "Meta Pages API live" },
      { platform: "linkedin", status: "live", publishing: true, analytics: true, inbox: false, note: "Member & Org social publishing live" },
      { platform: "bluesky", status: "live", publishing: true, analytics: true, inbox: false, note: "ATProto OAuth live" },
      { platform: "youtube", status: "pilot", publishing: false, analytics: true, inbox: false, note: "Analytics live; upload pilot gated" },
      { platform: "x", status: "requires_payment", publishing: false, analytics: false, inbox: false, note: "X API paid tier required" },
      { platform: "google_business", status: "requires_review", publishing: false, analytics: false, inbox: false, note: "Google Business approval pending" },
      { platform: "threads", status: "requires_review", publishing: false, analytics: false, inbox: false, note: "Threads Meta app review pending" },
      { platform: "tiktok", status: "requires_review", publishing: false, analytics: false, inbox: false, note: "TikTok app audit pending" },
      { platform: "pinterest", status: "disabled", publishing: false, analytics: false, inbox: false, note: "Disabled by product capability gate" },
    ],
    content_items: [
      {
        id: SYNTHETIC_CONTENT_1_ID,
        brand_id: SYNTHETIC_BRAND_1_ID,
        title: "December Brand Kit Launch",
        caption: "Clean layout templates and instant channel previews now ready for all active workspaces.",
        hashtags: ["#brandcraft", "#designops"],
        platform: "instagram",
        format: "carousel",
        objective: "Launch awareness",
        status: "scheduled",
        scheduled_at: isoOffset(18),
        published_at: null,
        media_urls: [tinyPngDataUrl],
        updated_at: isoOffset(-1),
        created_at: isoOffset(-10),
      },
      {
        id: SYNTHETIC_CONTENT_2_ID,
        brand_id: SYNTHETIC_BRAND_1_ID,
        title: "Studio Workflow Breakdown",
        caption: "How creative leads move from ideation canvas to verified publication in four clear stages.",
        hashtags: ["#workflow", "#socialops"],
        platform: "linkedin",
        format: "image",
        objective: "Thought leadership",
        status: "published",
        scheduled_at: null,
        published_at: isoOffset(-36),
        media_urls: [tinyPngDataUrl],
        updated_at: isoOffset(-36),
        created_at: isoOffset(-48),
      },
      {
        id: SYNTHETIC_CONTENT_3_ID,
        brand_id: SYNTHETIC_BRAND_1_ID,
        title: "Winter Roast Tasting Notes",
        caption: "Manual recovery check demo post ready for admin confirmation.",
        hashtags: ["#specialtycoffee"],
        platform: "bluesky",
        format: "text",
        objective: "Community",
        status: "scheduled",
        scheduled_at: null,
        published_at: null,
        media_urls: [],
        updated_at: isoOffset(-3),
        created_at: isoOffset(-20),
      },
    ],
    content_targets: [
      {
        id: SYNTHETIC_TARGET_1_ID,
        content_id: SYNTHETIC_CONTENT_1_ID,
        social_account_id: SYNTHETIC_ACCOUNT_IG_ID,
        status: "queued",
        scheduled_at: isoOffset(18),
        published_at: null,
        provider_post_id: null,
        last_error: null,
        attempt_count: 0,
        updated_at: isoOffset(-1),
      },
      {
        id: SYNTHETIC_TARGET_2_ID,
        content_id: SYNTHETIC_CONTENT_2_ID,
        social_account_id: SYNTHETIC_ACCOUNT_LI_ID,
        status: "published",
        scheduled_at: isoOffset(-38),
        published_at: isoOffset(-36),
        provider_post_id: "urn:li:share:9990001",
        last_error: null,
        attempt_count: 1,
        updated_at: isoOffset(-36),
      },
      {
        id: SYNTHETIC_TARGET_3_ID,
        content_id: SYNTHETIC_CONTENT_3_ID,
        social_account_id: SYNTHETIC_ACCOUNT_BS_ID,
        status: "needs_review",
        scheduled_at: null,
        published_at: null,
        provider_post_id: null,
        last_error: "Timeout waiting for provider receipt.",
        attempt_count: 1,
        updated_at: isoOffset(-1),
      },
    ],
    publishing_attempts: [],
    publishing_manual_resolutions: [],
    publishing_visibility_checks: [],
    arstar_ideas: [
      {
        id: "80000000-0000-4000-8000-000000000001",
        workspace_id: SYNTHETIC_WORKSPACE_ID,
        brand_id: SYNTHETIC_BRAND_1_ID,
        title: "Customer Behind-the-Scenes Reel",
        body: "Show a 20-second desk-to-publish turnaround using Design Studio templates.",
        platform: "instagram",
        status: "active",
        tags: ["video", "product"],
        updated_at: isoOffset(-5),
        created_at: isoOffset(-5),
      },
    ],
    design_studio_projects: [
      {
        id: "81000000-0000-4000-8000-000000000001",
        owner_id: SYNTHETIC_USER_ID,
        brand_id: SYNTHETIC_BRAND_1_ID,
        name: "Launch Cover 4:5",
        revision: 1,
        updated_at: isoOffset(-2),
        document: {
          pages: [
            {
              id: "page-1",
              name: "Cover",
              width: 1080,
              height: 1350,
              background: "#FFFFFF",
              objects: [
                {
                  id: "obj-1",
                  type: "rect",
                  name: "Banner",
                  x: 80,
                  y: 80,
                  width: 920,
                  height: 460,
                  fill: "#0F52BA",
                  rx: 28,
                  opacity: 1,
                  rotation: 0,
                },
                {
                  id: "obj-2",
                  type: "text",
                  name: "Headline",
                  x: 130,
                  y: 220,
                  width: 820,
                  height: 180,
                  text: "ARSTARCOM STUDIO",
                  fontSize: 64,
                  fontWeight: "800",
                  fill: "#FFFFFF",
                  opacity: 1,
                  rotation: 0,
                },
              ],
            },
          ],
          activePageId: "page-1",
        },
      },
    ],
    planning_workspace_canvas_states: [],
    planning_canvas_states: [],
    social_post_archive: [
      {
        id: "82000000-0000-4000-8000-000000000001",
        brand_id: SYNTHETIC_BRAND_1_ID,
        social_account_id: SYNTHETIC_ACCOUNT_IG_ID,
        platform: "instagram",
        provider_post_id: "ig-arch-1",
        caption: "Brand system palette update: high-contrast Sapphire Blue & Gold cards across mobile and desktop.",
        permalink: "https://instagram.com/p/synthetic01",
        media_url: tinyPngDataUrl,
        published_at: isoOffset(-72),
        metrics: { likes: 184, comments: 23, shares: 14, views: 2450 },
      },
    ],
    social_post_import_state: [],
    social_post_metrics: [
      {
        id: "83000000-0000-4000-8000-000000000001",
        brand_id: SYNTHETIC_BRAND_1_ID,
        content_target_id: SYNTHETIC_TARGET_2_ID,
        social_account_id: SYNTHETIC_ACCOUNT_LI_ID,
        platform: "linkedin",
        reach: 1920,
        impressions: 3420,
        likes: 112,
        comments: 19,
        shares: 14,
        saves: 9,
        clicks: 64,
        video_views: 0,
        captured_at: isoOffset(-12),
      },
    ],
    social_profile_snapshots: [
      {
        id: "84000000-0000-4000-8000-000000000001",
        social_account_id: SYNTHETIC_ACCOUNT_BS_ID,
        platform: "bluesky",
        followers_count: 1480,
        following_count: 192,
        posts_count: 68,
        captured_at: isoOffset(-6),
      },
    ],
    operational_heartbeats: [
      {
        worker_key: "publishing_worker",
        job_name: "publishing_worker",
        last_started_at: isoOffset(-0.03),
        last_succeeded_at: isoOffset(-0.02),
        last_failed_at: null,
        last_error: null,
        last_duration_ms: 420,
        status: "ok",
        metadata: {},
        updated_at: isoOffset(-0.02),
      },
    ],
    operational_events: [],
    brandmind_learning_events: [],
    brandmind_learning_profiles: [],
    brandmind_crm_leads: [
      {
        id: SYNTHETIC_LEAD_1_ID,
        brand_id: SYNTHETIC_BRAND_1_ID,
        contact_name: "Amara Kigozi",
        email: "amara@example.com",
        phone: "+256700000101",
        stage: "qualified",
        source: "whatsapp",
        notes: "Requested retainer scope for 2 brands.",
        estimated_value: 450,
        outcome_type: null,
        outcome_value: null,
        outcome_currency: null,
        outcome_notes: null,
        outcome_recorded_at: null,
        next_action: "Send Q1 social media schedule proposal",
        owner_id: SYNTHETIC_USER_ID,
        updated_at: isoOffset(-6),
        created_at: isoOffset(-48),
      },
    ],
    brandmind_crm_followups: [
      {
        id: "61000000-0000-4000-8000-000000000001",
        brand_id: SYNTHETIC_BRAND_1_ID,
        lead_id: SYNTHETIC_LEAD_1_ID,
        title: "Send Q1 social media schedule proposal",
        due_at: isoOffset(24),
        due_on: isoOffset(24).slice(0, 10),
        status: "pending",
        assigned_to: SYNTHETIC_USER_ID,
        created_at: isoOffset(-12),
      },
    ],
    brandmind_crm_contact_events: [],
    brandmind_crm_email_drafts: [],
    brandmind_crm_website_inquiries: [],
    brandmind_crm_website_keys: [],
    brandmind_whatsapp_connections: [
      {
        id: "71000000-0000-4000-8000-000000000001",
        brand_id: SYNTHETIC_BRAND_1_ID,
        phone_number_id: "100020003000",
        display_phone_number: "+256 700 123 456",
        status: "connected",
        verified_at: "2026-11-10T10:00:00Z",
        created_at: "2026-11-10T10:00:00Z",
      },
    ],
    brandmind_whatsapp_conversations: [
      {
        id: SYNTHETIC_WA_CONV_1_ID,
        brand_id: SYNTHETIC_BRAND_1_ID,
        customer_wa_id: "256700112233",
        customer_display_name: "Sarah Namukasa",
        state: "open",
        last_message_at: isoOffset(-2),
        assigned_to: SYNTHETIC_USER_ID,
      },
    ],
    brandmind_whatsapp_messages: [
      {
        id: "72000000-0000-4000-8000-000000000001",
        brand_id: SYNTHETIC_BRAND_1_ID,
        conversation_id: SYNTHETIC_WA_CONV_1_ID,
        direction: "inbound",
        media_type: "text",
        body: "Hello! Can you share pricing and schedule availability for December?",
        provider_status: "delivered",
        provider_timestamp: isoOffset(-2),
        created_at: isoOffset(-2),
      },
    ],
    brandmind_whatsapp_conversation_leads: [
      {
        brand_id: SYNTHETIC_BRAND_1_ID,
        conversation_id: SYNTHETIC_WA_CONV_1_ID,
        lead_id: SYNTHETIC_LEAD_1_ID,
      },
    ],
    brandmind_plans: [
      {
        key: "free",
        name: "Free Core",
        account_limit: 4,
        brand_limit: 1,
        monthly_publications_limit: 60,
        monthly_ai_actions_limit: 50,
        storage_mb_limit: 100,
        feature_flags: { free_insights: true, manual_core: true, csv_export: true, best_time: true, link_in_bio: true },
      },
    ],
    arstar_plans: [
      {
        key: "free",
        name: "Free / Manage",
        tagline: "Run one brand cleanly with manual publishing, free analytics, CRM basics & local AI.",
        monthly_usd_cents: 0,
        yearly_usd_cents: 0,
        brand_limit: 1,
        account_limit: 4,
        seat_limit: 1,
        publication_limit: 60,
        ai_action_limit: 50,
        storage_mb: 100,
        report_run_limit: 5,
        campaign_limit: 0,
        workflow_capacity: 0,
        feature_flags: {
          free_insights: true,
          manual_core: true,
          csv_export: true,
          best_time: true,
          link_in_bio: true,
          brand_kit: true,
          basic_brand_intelligence: true,
          basic_crm: true,
          basic_ai: true,
          brand_brain: false,
          advanced_brand: false,
          campaigns: false,
          recurring_workflows: false,
          mcp_access: false,
          approvals: false,
          bulk_design: false,
          multi_brand_campaigns: false,
          crm_automation: false,
          white_label: false,
        },
      },
      {
        key: "pro",
        name: "Pro / Grow",
        tagline: "Scale up to 3 brands with 5 channels per brand, Brand Intelligence, and campaigns.",
        monthly_usd_cents: 999,
        yearly_usd_cents: 9990,
        brand_limit: 3,
        account_limit: 5,
        seat_limit: 3,
        publication_limit: 300,
        ai_action_limit: 1000,
        storage_mb: 10240,
        report_run_limit: 50,
        campaign_limit: 15,
        workflow_capacity: 5,
        feature_flags: {
          free_insights: true,
          manual_core: true,
          csv_export: true,
          best_time: true,
          link_in_bio: true,
          brand_kit: true,
          basic_brand_intelligence: true,
          basic_crm: true,
          basic_ai: true,
          brand_brain: true,
          advanced_brand: true,
          campaigns: true,
          recurring_workflows: true,
          mcp_access: true,
          approvals: false,
          bulk_design: false,
          multi_brand_campaigns: false,
          crm_automation: true,
          white_label: false,
        },
      },
      {
        key: "plus",
        name: "Plus / Scale",
        tagline: "Built for multi-brand teams and agencies with approvals and bulk workflows.",
        monthly_usd_cents: 4999,
        yearly_usd_cents: 49990,
        brand_limit: 15,
        account_limit: null,
        seat_limit: 15,
        publication_limit: 1500,
        ai_action_limit: 5000,
        storage_mb: 40960,
        report_run_limit: 250,
        campaign_limit: 75,
        workflow_capacity: 30,
        feature_flags: {
          free_insights: true,
          manual_core: true,
          csv_export: true,
          best_time: true,
          link_in_bio: true,
          brand_kit: true,
          basic_brand_intelligence: true,
          basic_crm: true,
          basic_ai: true,
          brand_brain: true,
          advanced_brand: true,
          campaigns: true,
          recurring_workflows: true,
          mcp_access: true,
          approvals: true,
          bulk_design: true,
          multi_brand_campaigns: true,
          crm_automation: true,
          white_label: false,
        },
      },
    ],
    arstar_customer_success_events: [],
    arstar_assistant_runs: [],
    arstar_workspace_custom_policies: [],
    arstar_storage_reservations: [],
    brandmind_workspace_subscriptions: [
      {
        workspace_id: SYNTHETIC_WORKSPACE_ID,
        plan_key: "free",
        account_limit: 4,
        payment_status: "free",
        updated_at: "2026-10-01T08:00:00Z",
      },
    ],
    arstar_usage_counters: [
      {
        workspace_id: SYNTHETIC_WORKSPACE_ID,
        metric: "ai_actions",
        period_start: "2026-11-01",
        used: 9,
      },
      {
        workspace_id: SYNTHETIC_WORKSPACE_ID,
        metric: "reports",
        period_start: "2026-11-01",
        used: 2,
      },
      {
        workspace_id: SYNTHETIC_WORKSPACE_ID,
        metric: "campaigns",
        period_start: "2026-11-01",
        used: 1,
      },
    ],
    arstar_publication_usage: [
      {
        target_id: SYNTHETIC_TARGET_2_ID,
        workspace_id: SYNTHETIC_WORKSPACE_ID,
        published_at: isoOffset(-36),
      },
    ],
    arstar_extension_grants: [],
    arstar_link_pages: [
      {
        id: "90000000-0000-4000-8000-000000000001",
        brand_id: SYNTHETIC_BRAND_1_ID,
        slug: "demo",
        title: "Photex Studio",
        bio: "Editorial design kits, monthly launch calendar, and direct consultation booking.",
        avatar_url: tinyPngDataUrl,
        links: [
          { label: "Book Creative Consultation", url: "https://example.com/book", note: "15-min call" },
          { label: "View Brand Guidelines", url: "https://example.com/guidelines", note: "Updated Nov 2026" },
        ],
        theme: { bg: "#0F52BA", fg: "#FFFFFF", accent: "#D4A63A" },
        is_public: true,
        views: 128,
        updated_at: isoOffset(-3),
      },
    ],
    arstar_brand_kit_pages: [
      {
        brand_id: SYNTHETIC_BRAND_1_ID,
        workspace_id: SYNTHETIC_WORKSPACE_ID,
        slug: "demo-kit",
        headline: "Official Photex Studio Brand Guidelines & Voice",
        accent: "#0F52BA",
        show_palette: true,
        show_voice: true,
        show_pillars: true,
        is_public: true,
        views: 42,
        updated_at: isoOffset(-4),
      },
    ],
    arstar_best_times: [
      { brand_id: SYNTHETIC_BRAND_1_ID, platform: "instagram", dow: 2, hour: 10, published_posts: 8, label: "Tue 10:00" },
      { brand_id: SYNTHETIC_BRAND_1_ID, platform: "linkedin", dow: 4, hour: 9, published_posts: 5, label: "Thu 09:00" },
    ],
    arstar_competitors: [
      {
        id: "92000000-0000-4000-8000-000000000001",
        brand_id: SYNTHETIC_BRAND_1_ID,
        display_name: "Northstar Creative",
        platform: "instagram",
        handle: "northstar.creative",
        profile_url: "https://instagram.com/northstar.creative",
        followers: 12400,
        posts: 84,
        last_synced_at: isoOffset(-24),
        created_at: isoOffset(-72),
      },
    ],
    arstar_competitor_snapshots: [
      {
        id: "93000000-0000-4000-8000-000000000001",
        competitor_id: "92000000-0000-4000-8000-000000000001",
        followers: 12400,
        posts: 84,
        engagement: 3.4,
        captured_at: isoOffset(-24),
      },
    ],
    brandmind_integration_requests: [],
    brandmind_upgrade_requests: [],
    brandmind_support_requests: [
      {
        id: "94000000-0000-4000-8000-000000000001",
        ticket_number: "ARST-20261129-DEMO",
        user_id: SYNTHETIC_USER_ID,
        workspace_id: SYNTHETIC_WORKSPACE_ID,
        brand_id: SYNTHETIC_BRAND_1_ID,
        contact_email: "synthetic@brandmind.test",
        category: "publishing",
        subject: "Verify Instagram reel status sync",
        priority: "normal",
        status: "in_progress",
        plan_tier_snapshot: "free",
        message: "Checking publishing verification after reconnect.",
        created_at: isoOffset(-6),
        updated_at: isoOffset(-2),
      },
    ],
    brandmind_support_messages: [
      {
        id: "95000000-0000-4000-8000-000000000001",
        ticket_id: "94000000-0000-4000-8000-000000000001",
        author_type: "customer",
        author_user_id: SYNTHETIC_USER_ID,
        is_internal_note: false,
        body: "Checking publishing verification after reconnect.",
        delivery_status: "queued_in_app",
        created_at: isoOffset(-6),
      },
    ],
    brandmind_support_events: [
      {
        id: "96000000-0000-4000-8000-000000000001",
        ticket_id: "94000000-0000-4000-8000-000000000001",
        actor_user_id: SYNTHETIC_USER_ID,
        actor_type: "customer",
        event_type: "ticket_created",
        to_value: "new",
        note: "Submitted under publishing (normal)",
        created_at: isoOffset(-6),
      },
    ],
    arstar_platform_admins: [
      {
        user_id: SYNTHETIC_USER_ID,
        role: "super_admin",
        status: "active",
        require_mfa: true,
        reason: "Synthetic E2E operator",
        created_at: "2026-10-01T08:00:00Z",
        updated_at: "2026-10-01T08:00:00Z",
      },
    ],
    arstar_admin_audit_logs: [],
    arstar_workspace_restrictions: [],
    arstar_billing_complaints: [],
    arstar_user_preferences: [],
    arstar_cse_recommendations: [],
    arstar_assistant_runs: [],
    arstar_publication_reservations: [],
    arstar_media_operation_locks: [],
    arstar_storage_transfer_events: [],
    arstar_storage_package_research: [
      { key: "pkg_1gb", label: "Starter 1 GB", storage_gib: 1, storage_mib: 1024, research_monthly_usd_cents: 49, is_research_only: true, is_active_for_billing: false },
      { key: "pkg_5gb", label: "Creator 5 GB", storage_gib: 5, storage_mib: 5120, research_monthly_usd_cents: 149, is_research_only: true, is_active_for_billing: false },
      { key: "pkg_10gb", label: "Studio 10 GB", storage_gib: 10, storage_mib: 10240, research_monthly_usd_cents: 249, is_research_only: true, is_active_for_billing: false },
    ],
    arstar_media_backup_manifests: [],
    arstar_workspace_custom_policies: [],
    arstar_grant_audit_log: [],
    oauth_clients: [],
    oauth_authorization_codes: [],
  };
}

function resolveField(row, path, tables) {
  if (!path.includes(".")) return row[path];
  const [rel, field] = path.split(".");
  if (rel === "brands") {
    const b = tables.brands.find((x) => x.id === row.brand_id);
    return b ? b[field] : undefined;
  }
  if (rel === "content_items") {
    const c = tables.content_items.find((x) => x.id === row.content_id);
    return c ? c[field] : undefined;
  }
  if (rel === "social_accounts") {
    const a = tables.social_accounts.find((x) => x.id === row.social_account_id);
    return a ? a[field] : undefined;
  }
  return row[path];
}

function matchCondition(val, expr) {
  if (expr.startsWith("not.")) {
    return !matchCondition(val, expr.slice(4));
  }
  if (expr.startsWith("eq.")) {
    const target = expr.slice(3);
    if (target === "true") return val === true;
    if (target === "false") return val === false;
    return String(val ?? "") === target;
  }
  if (expr.startsWith("neq.")) {
    return String(val ?? "") !== expr.slice(4);
  }
  if (expr.startsWith("is.")) {
    const target = expr.slice(3);
    if (target === "null") return val === null || val === undefined;
    if (target === "true") return val === true;
    if (target === "false") return val === false;
    return val === target;
  }
  if (expr.startsWith("in.(") && expr.endsWith(")")) {
    const items = expr.slice(4, -1).split(",").map((s) => s.replace(/^"|"$/g, ""));
    return items.includes(String(val ?? ""));
  }
  if (expr.startsWith("ilike.")) {
    const pattern = expr.slice(6).replace(/%/g, ".*");
    return new RegExp(`^${pattern}$`, "i").test(String(val ?? ""));
  }
  if (expr.startsWith("gte.")) return val != null && String(val) >= expr.slice(4);
  if (expr.startsWith("lte.")) return val != null && String(val) <= expr.slice(4);
  if (expr.startsWith("gt.")) return val != null && String(val) > expr.slice(3);
  if (expr.startsWith("lt.")) return val != null && String(val) < expr.slice(3);
  return true;
}

function splitTopLevelCommas(str) {
  const parts = [];
  let depth = 0;
  let cur = "";
  for (const ch of str) {
    if (ch === "(") depth += 1;
    else if (ch === ")") depth -= 1;
    if (ch === "," && depth === 0) {
      parts.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (cur) parts.push(cur);
  return parts;
}

function matchExpr(row, expr, tables) {
  if (expr.startsWith("and(") && expr.endsWith(")")) {
    return splitTopLevelCommas(expr.slice(4, -1)).every((part) => matchExpr(row, part, tables));
  }
  if (expr.startsWith("or(") && expr.endsWith(")")) {
    return splitTopLevelCommas(expr.slice(3, -1)).some((part) => matchExpr(row, part, tables));
  }
  const dot = expr.indexOf(".");
  if (dot === -1) return true;
  // Support embedded fields like content_items.brand_id.in.(...)
  const parts = expr.split(".");
  if (parts.length >= 3 && ["brands", "content_items", "social_accounts"].includes(parts[0])) {
    const val = resolveField(row, `${parts[0]}.${parts[1]}`, tables);
    return matchCondition(val, parts.slice(2).join("."));
  }
  const field = expr.slice(0, dot);
  const cond = expr.slice(dot + 1);
  return matchCondition(row[field], cond);
}

function attachRelations(row, selectParam, tables, tableName) {
  const out = { ...row };
  if (!selectParam) return out;
  if (tableName === "workspaces" && selectParam.includes("brands")) {
    out.brands = tables.brands.filter((b) => b.workspace_id === row.id);
  }
  if ((tableName === "content_items" || tableName === "content_targets") && selectParam.includes("brands")) {
    out.brands = tables.brands.find((b) => b.id === row.brand_id) ?? null;
  }
  if (tableName === "content_targets" && selectParam.includes("content_items")) {
    const ci = tables.content_items.find((c) => c.id === row.content_id) ?? null;
    out.content_items = ci ? { ...ci, brands: tables.brands.find((b) => b.id === ci.brand_id) ?? null } : null;
  }
  if (tableName === "content_targets" && selectParam.includes("social_accounts")) {
    out.social_accounts = tables.social_accounts.find((a) => a.id === row.social_account_id) ?? null;
  }
  return out;
}

export function startSyntheticSupabaseServer(port = 54321) {
  const db = buildSeedDb();
  const user = createSyntheticUser();

  const readJsonBody = (req) =>
    new Promise((resolve) => {
      const chunks = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        const raw = Buffer.concat(chunks).toString("utf8");
        try {
          resolve(raw ? JSON.parse(raw) : {});
        } catch {
          resolve({});
        }
      });
    });

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || "/", `http://127.0.0.1:${port}`);
    const path = url.pathname;
    const method = req.method || "GET";

    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,HEAD,POST,PUT,PATCH,DELETE,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "*");
    if (method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    const send = (status, data, extraHeaders = {}) => {
      res.writeHead(status, { "Content-Type": "application/json", ...extraHeaders });
      res.end(JSON.stringify(data));
    };

    // Auth endpoints
    if (path === "/auth/v1/token") {
      const body = await readJsonBody(req);
      const email = String(body.email || user.email).toLowerCase();
      if (url.searchParams.get("grant_type") === "password" && email !== user.email) {
        return send(400, { error: "invalid_grant", error_description: "Invalid login credentials" });
      }
      const nowSec = Math.floor(Date.now() / 1000);
      const accessToken = signJwt({
        iss: `http://127.0.0.1:${port}/auth/v1`,
        sub: user.id,
        aud: "authenticated",
        exp: nowSec + 7200,
        iat: nowSec,
        email: user.email,
        role: "authenticated",
        aal: "aal2",
        amr: [{ method: "totp", timestamp: nowSec }],
        user_metadata: user.user_metadata,
      });
      return send(200, {
        access_token: accessToken,
        token_type: "bearer",
        expires_in: 7200,
        expires_at: nowSec + 7200,
        refresh_token: "synthetic-refresh-token",
        user,
      });
    }

    if (path === "/auth/v1/user") {
      const authHeader = req.headers.authorization || "";
      if (!authHeader.startsWith("Bearer ") || authHeader.slice(7) === "synthetic-e2e-publishable-key") {
        return send(401, { error: "unauthorized", message: "Missing bearer token" });
      }
      if (method === "PUT") {
        const body = await readJsonBody(req);
        if (body.data && typeof body.data === "object") {
          user.user_metadata = { ...user.user_metadata, ...body.data };
        }
        return send(200, { user });
      }
      return send(200, user);
    }

    if (path === "/auth/v1/factors") {
      return send(200, user.factors);
    }

    if (path === "/auth/v1/admin/users") {
      return send(200, { users: [user], aud: "authenticated", nextPage: null, lastPage: 1, total: 1 });
    }

    if (path.startsWith("/auth/v1/admin/users/")) {
      return send(200, { user });
    }

    if (path === "/auth/v1/logout") {
      res.writeHead(204);
      res.end();
      return;
    }

    // RPC endpoints
    if (path.startsWith("/rest/v1/rpc/")) {
      const fn = path.slice("/rest/v1/rpc/".length);
      const body = await readJsonBody(req);
      if (fn === "arstar_plan_for") return send(200, "free");
      if (fn === "arstar_brand_account_limit") return send(200, 4);
      if (fn === "arstar_reserve_storage") {
        return send(200, { reserved: true, deduplicated: false, reservationId: crypto.randomUUID() });
      }
      if (fn === "arstar_release_storage_reservation") return send(200, true);
      if (fn === "arstar_reserve_publication_slots") {
        return send(200, { reserved: true, reservationId: crypto.randomUUID(), reservedCount: body.p_count ?? 1 });
      }
      if (fn === "arstar_settle_publication_reservation") return send(200, true);
      if (fn === "arstar_acquire_media_delete_lock") return send(200, crypto.randomUUID());
      if (fn === "arstar_release_media_lock") return send(200, true);
      if (fn === "arstar_plan_limit") {
        const limits = { accounts: 4, brands: 1, publications: 60, ai_actions: 50, reports: 10, campaigns: 5, storage_mb: 100 };
        return send(200, limits[body.p_metric] ?? 50);
      }
      if (fn === "arstar_usage_this_period") {
        const used = { accounts: 3, brands: 2, publications: 12, ai_actions: 9, reports: 2, campaigns: 1, storage_mb: 12 };
        return send(200, used[body.p_metric] ?? 0);
      }
      if (fn === "arstar_entitlement") {
        if (typeof body.p_feature === "string") {
          const freeFeatures = new Set([
            "analytics",
            "free_insights",
            "manual_core",
            "csv_export",
            "best_time",
            "link_in_bio",
            "brand_kit",
            "basic_brand_intelligence",
            "basic_crm",
            "basic_ai",
          ]);
          return send(200, freeFeatures.has(body.p_feature));
        }
        const limits = { accounts: 4, brands: 1, publications: 60, ai_actions: 50, reports: 10, campaigns: 5, storage_mb: 100 };
        const used = { accounts: 3, brands: 2, publications: 12, ai_actions: 9, reports: 2, campaigns: 1, storage_mb: 12 };
        const lim = limits[body.p_metric] ?? 50;
        const u = used[body.p_metric] ?? 0;
        return send(200, { plan: "free", metric: body.p_metric, limit: lim, used: u, remaining: Math.max(0, lim - u), allowed: u < lim });
      }
      if (fn === "arstar_workspace_storage_bytes") return send(200, 12_500_000);
      if (fn === "arstar_increment_public_page_view") return send(200, true);
      if (fn === "arstar_consume") return send(200, true);
      if (fn === "arstar_usage_increment") return send(200, 1);
      if (fn === "arstar_promote_idea_to_draft") {
        const idea = db.arstar_ideas.find((i) => i.id === body.p_idea_id);
        const newId = crypto.randomUUID();
        if (idea) {
          db.content_items.push({
            id: newId,
            brand_id: body.p_brand_id || idea.brand_id,
            title: idea.title,
            caption: idea.body || idea.title,
            hashtags: [],
            platform: idea.platform || "instagram",
            format: "text",
            objective: "Idea promotion",
            status: "draft",
            scheduled_at: null,
            published_at: null,
            media_urls: [],
            updated_at: new Date().toISOString(),
            created_at: new Date().toISOString(),
          });
        }
        return send(200, newId);
      }
      if (fn === "arstar_convert_whatsapp_to_lead") {
        const newLeadId = crypto.randomUUID();
        db.brandmind_crm_leads.push({
          id: newLeadId,
          brand_id: SYNTHETIC_BRAND_1_ID,
          contact_name: "Sarah Namukasa",
          email: null,
          phone: "+256700112233",
          stage: "new",
          source: "whatsapp",
          notes: "Converted from WhatsApp inbox.",
          estimated_value: 250,
          owner_id: SYNTHETIC_USER_ID,
          updated_at: new Date().toISOString(),
          created_at: new Date().toISOString(),
        });
        return send(200, newLeadId);
      }
      if (fn === "resolve_uncertain_publishing_target") {
        return send(200, { targetId: body.p_target_id, status: body.p_resolution || "published", aggregateStatus: "published", manuallyVerified: true });
      }
      if (fn === "arstar_admin_overview_stats") {
        return send(200, {
          totalWorkspaces: db.workspaces.length,
          openTickets: db.brandmind_support_requests.filter((t) => ["new", "in_progress", "awaiting_customer"].includes(t.status)).length,
          newTickets: db.brandmind_support_requests.filter((t) => t.status === "new").length,
          urgentTickets: db.brandmind_support_requests.filter((t) => t.priority === "urgent" && !["resolved", "closed"].includes(t.status)).length,
          pendingUpgrades: db.brandmind_upgrade_requests.filter((u) => u.status === "pending").length,
          openBillingComplaints: db.arstar_billing_complaints.filter((c) => ["open", "investigating"].includes(c.status)).length,
          activeWorkspaceRestrictions: db.arstar_workspace_restrictions.filter((r) => r.active).length,
          avgCsat: null,
          csatResponses: 0,
        });
      }
      if (fn.startsWith("arstar_admin_")) {
        return send(200, { ok: true });
      }
      if (fn === "brandmind_schema_health") return send(200, { ok: true });
      return send(200, {});
    }

    // Storage endpoints
    if (path.startsWith("/storage/v1/object/")) {
      const objPath = path.replace(/^\/storage\/v1\/object\/(?:public\/|sign\/)?/, "");
      if (method === "GET") {
        res.writeHead(200, { "Content-Type": "image/svg+xml" });
        res.end(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#0F52BA"/></svg>`);
        return;
      }
      if (path.includes("/object/sign/")) {
        return send(200, { signedURL: `/storage/v1/object/public/${objPath}?token=synthetic` });
      }
      if (path.includes("/object/list/")) {
        return send(200, []);
      }
      return send(200, { Key: objPath, Id: crypto.randomUUID() });
    }

    // PostgREST table routes
    if (path.startsWith("/rest/v1/")) {
      const table = path.slice("/rest/v1/".length).split("/")[0];
      if (!db[table]) db[table] = [];
      const rows = db[table];

      const filterRows = (sourceRows) => {
        let filtered = sourceRows;
        for (const [key, val] of url.searchParams.entries()) {
          if (["select", "order", "limit", "offset", "on_conflict"].includes(key)) continue;
          if (key === "or") {
            const inner = val.startsWith("(") && val.endsWith(")") ? val.slice(1, -1) : val;
            const branches = splitTopLevelCommas(inner);
            filtered = filtered.filter((r) => branches.some((b) => matchExpr(r, b, db)));
          } else {
            filtered = filtered.filter((r) => matchExpr(r, `${key}.${val}`, db));
          }
        }
        return filtered;
      };

      if (method === "GET" || method === "HEAD") {
        const selectParam = url.searchParams.get("select") || "*";
        let filtered = filterRows(rows.map((r) => attachRelations(r, selectParam, db, table)));

        const orderParam = url.searchParams.get("order");
        if (orderParam) {
          const specs = orderParam.split(",").map((s) => {
            const [col, dir] = s.split(".");
            return { col, desc: dir === "desc" };
          });
          filtered.sort((a, b) => {
            for (const { col, desc } of specs) {
              const av = String(a[col] ?? "");
              const bv = String(b[col] ?? "");
              if (av !== bv) return desc ? bv.localeCompare(av) : av.localeCompare(bv);
            }
            return 0;
          });
        }

        const total = filtered.length;
        const rangeHdr = req.headers.range;
        if (rangeHdr && rangeHdr.includes("-")) {
          const [startS, endS] = rangeHdr.replace("bytes=", "").split("-");
          const start = Number.parseInt(startS, 10) || 0;
          const end = Number.parseInt(endS, 10);
          filtered = filtered.slice(start, Number.isFinite(end) ? end + 1 : undefined);
        }
        const limitParam = url.searchParams.get("limit");
        if (limitParam) {
          filtered = filtered.slice(0, Number.parseInt(limitParam, 10) || filtered.length);
        }

        const accept = req.headers.accept || "";
        const prefer = String(req.headers.prefer || "");
        const headers = {};
        if (prefer.includes("count=exact")) {
          headers["Content-Range"] = total ? `0-${Math.max(0, filtered.length - 1)}/${total}` : "*/0";
        }
        if (method === "HEAD") {
          res.writeHead(200, { "Content-Type": "application/json", ...headers });
          res.end();
          return;
        }
        if (accept.includes("application/vnd.pgrst.object+json")) {
          if (filtered.length !== 1) {
            return send(406, { code: "PGRST116", message: "The result contains 0 rows" });
          }
          return send(200, filtered[0], headers);
        }
        return send(200, filtered, headers);
      }

      if (method === "POST" || method === "PATCH" || method === "DELETE") {
        const body = await readJsonBody(req);
        const accept = req.headers.accept || "";
        const prefer = String(req.headers.prefer || "");
        if (method === "POST") {
          const items = Array.isArray(body) ? body : [body];
          const conflictCol = url.searchParams.get("on_conflict");
          const saved = items.map((item) => {
            if (prefer.includes("resolution=merge-duplicates") && conflictCol && item[conflictCol]) {
              const existing = rows.find((r) => r[conflictCol] === item[conflictCol]);
              if (existing) {
                Object.assign(existing, item);
                return existing;
              }
            }
            const next = { id: item.id || crypto.randomUUID(), created_at: item.created_at || new Date().toISOString(), ...item };
            rows.push(next);
            return next;
          });
          return send(201, accept.includes("application/vnd.pgrst.object+json") ? saved[0] : saved);
        }
        if (method === "PATCH") {
          const matched = filterRows(rows);
          for (const row of matched) Object.assign(row, body, { updated_at: new Date().toISOString() });
          return send(200, accept.includes("application/vnd.pgrst.object+json") ? (matched[0] ?? null) : matched);
        }
        if (method === "DELETE") {
          const matched = new Set(filterRows(rows));
          db[table] = rows.filter((r) => !matched.has(r));
          return send(200, Array.from(matched));
        }
      }
    }

    return send(404, { error: "Not found", path });
  });

  return new Promise((resolve) => {
    server.listen(port, "127.0.0.1", () => resolve({ server, db }));
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.SYNTHETIC_SUPABASE_PORT || 54321);
  await startSyntheticSupabaseServer(port);
  console.log(`Synthetic Supabase server listening on http://127.0.0.1:${port}`);
}
