export const ACTIVE_SOCIAL_CONNECTORS = ["facebook","instagram","linkedin","x","bluesky","tiktok","threads","youtube","pinterest","google_business"] as const;
export const REQUESTABLE_SOCIAL_CONNECTORS = [
 "whatsapp_business","reddit","snapchat","mastodon","telegram"
] as const;
export type RequestableSocialConnector = typeof REQUESTABLE_SOCIAL_CONNECTORS[number];
export function isRequestableSocialConnector(value:unknown):value is RequestableSocialConnector {
 return typeof value==="string" && (REQUESTABLE_SOCIAL_CONNECTORS as readonly string[]).includes(value);
}
export function connectorDisclosure(platform:string):string {
 switch(platform){
  case "whatsapp_business":return "WhatsApp Business Platform requires a Meta Business portfolio, WhatsApp Business Account, verified phone number, approved permissions, a webhook and messaging templates. This is a customer messaging and CRM integration, not a social feed-publishing account.";
  case "tiktok":return "TikTok developer review and video.publish permissions may limit accounts and public posts.";
  case "x":return "X API access or developer billing may be required before publishing works.";
  case "instagram":return "Instagram Professional account and Meta app permissions are required.";
  case "facebook":return "A Facebook Page and approved Meta permissions are required.";
  case "linkedin":return "Personal publishing is supported; organization analytics and permissions are separate.";
  case "bluesky":return "ATProto OAuth; media and character limits apply.";
  case "pinterest":return "Pinterest requires developer API credentials and approval. Choose a board after OAuth. Image Pin publishing remains disabled until provider certification.";
  case "youtube":return "YouTube needs a Google OAuth project, YouTube Data API, channel consent and app verification. Uploads are disabled until setup and testing are complete.";
  case "threads":return "Threads requires a separate Meta Threads app, the threads_content_publish permission and app review before general availability. Text publishing is supported initially.";
  default:return "Planned integration. We cannot connect this provider until official API authorization is available.";
 }
}
