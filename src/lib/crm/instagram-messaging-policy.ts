import {normalizeSocialScopes} from "@/lib/social/social-scopes";
export const INSTAGRAM_MESSAGE_SCOPES=["instagram_basic","instagram_manage_messages","pages_manage_metadata","pages_messaging"] as const;
export function instagramMissingScopes(value:unknown){const granted=normalizeSocialScopes(value);return INSTAGRAM_MESSAGE_SCOPES.filter(scope=>!granted.includes(scope));}
export function instagramMessagingPageId(account:{platform:string;status:string;provider_account_id:string;scopes:unknown;metadata:unknown;token_expires_at?:string|null},now=Date.now()):string|null{
 const meta=account.metadata&&typeof account.metadata==="object"&&!Array.isArray(account.metadata)?account.metadata as Record<string,unknown>:{};
 const page=meta.facebookPageId;
 if(account.platform!=="instagram"||account.status!=="connected"||meta.provider!=="meta"||meta.connectionMethod!=="facebook_login"||meta.brandmindArchived||typeof page!=="string"||!/^\d{5,40}$/.test(page)||!/^\d{5,40}$/.test(account.provider_account_id)||instagramMissingScopes(account.scopes).length||(account.token_expires_at&&!(Date.parse(account.token_expires_at)>now)))return null;
 return page;
}
export function instagramAccountEligible(account:Parameters<typeof instagramMessagingPageId>[0]){return instagramMessagingPageId(account)!==null;}
export function matchesInstagramPage(value:unknown,pageId:string,instagramId:string):boolean{
 if(!value||typeof value!=="object"||Array.isArray(value))return false;
 const row=value as Record<string,unknown>,linked=row.instagram_business_account;
 return row.id===pageId&&!!linked&&typeof linked==="object"&&!Array.isArray(linked)&&(linked as Record<string,unknown>).id===instagramId;
}
