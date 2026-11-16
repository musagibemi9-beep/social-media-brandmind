import { normalizeSocialScopes } from "@/lib/social/social-scopes";

export type PublishingAccessSummary = {
  state: "connected" | "needs_connection" | "permission_required" | "unverified";
  message: string;
  requiredScopes: string[];
  missingScopes: string[];
};

type AccessAccount = {
  platform: string;
  status: string;
  scopes: unknown;
  metadata?: Record<string, unknown> | null;
};

export function getPublishingAccessSummary(account: AccessAccount): PublishingAccessSummary {
  if (account.status !== "connected" || account.metadata?.brandmindArchived === true) {
    return {
      state:"needs_connection", message:"The account is disconnected, expired or archived.",
      requiredScopes:[],missingScopes:[],
    };
  }
  const platform = account.platform.toLowerCase();
  const scopes = normalizeSocialScopes(account.scopes);
  let needed: string[]=[];
  if (platform==="facebook") needed=["pages_manage_posts"];
  else if(platform==="instagram") needed=[
    account.metadata?.connectionMethod==="instagram_login"
      ? "instagram_business_content_publish" : "instagram_content_publish",
  ];
  else if(platform==="linkedin") needed=[
    typeof account.metadata?.authorUrn === "string" &&
    account.metadata.authorUrn.startsWith("urn:li:organization:")
      ? "w_organization_social" : "w_member_social",
  ];
  else if(platform==="x") needed=["tweet.write","media.write"];
  else if(platform==="tiktok") needed=["video.publish"];
  else if(platform==="threads") needed=["threads_content_publish"];
  else if(platform==="pinterest") {
    needed=["boards:read","pins:write"];
    if (process.env.PINTEREST_PUBLISHING_ENABLED !== "true") return {
      state:"unverified",message:"Pinterest connection can be configured, but image publishing is pending provider acceptance.",
      requiredScopes:needed,missingScopes:[],
    };
    if (typeof account.metadata?.pinterestBoardId !== "string") return {
      state:"permission_required",message:"Select a Pinterest board before publishing.",
      requiredScopes:needed,missingScopes:[],
    };
  }
  else if(platform==="bluesky") return {
    state:"unverified",message:"OAuth connection exists; publishing session and provider result still require live certification.",
    requiredScopes:[],missingScopes:[],
  };
  if (needed.length===0) return {
    state:"unverified",message:"The adapter exists, but provider permissions have not been certified.",
    requiredScopes:[],missingScopes:[],
  };
  if (!scopes.length) return {
    state:"unverified",
    message:"Granted scopes have not been recorded for this connection; verify through the provider.",
    requiredScopes:needed,missingScopes:[],
  };
  const missingScopes=needed.filter(scope=>!scopes.includes(scope));
  if (missingScopes.length) return {
    state:"permission_required",
    message:"The recorded connection lacks one or more required publishing permissions.",
    requiredScopes:needed,missingScopes,
  };
  return {
    state:"connected",
    message:"Required publishing scopes are recorded, but live publication is not certified.",
    requiredScopes:needed,missingScopes:[],
  };
}
