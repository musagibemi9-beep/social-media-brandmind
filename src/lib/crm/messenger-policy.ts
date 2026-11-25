import {normalizeSocialScopes} from "@/lib/social/social-scopes";
export const MESSENGER_SCOPES=["pages_manage_metadata","pages_read_engagement","pages_messaging"] as const;
export function messengerMissingScopes(value:unknown){const granted=normalizeSocialScopes(value);return MESSENGER_SCOPES.filter(scope=>!granted.includes(scope));}
export function messengerAccountEligible(account:{platform:string;status:string;provider_account_id:string;scopes:unknown;metadata:unknown;token_expires_at?:string|null},now=Date.now()){
 const meta=account.metadata&&typeof account.metadata==="object"&&!Array.isArray(account.metadata)?account.metadata as Record<string,unknown>:{};
 return account.platform==="facebook"&&account.status==="connected"&&meta.provider==="meta"&&meta.pageId===account.provider_account_id&&!meta.brandmindArchived&&/^\d{5,40}$/.test(account.provider_account_id)&&!messengerMissingScopes(account.scopes).length&&(!account.token_expires_at||Date.parse(account.token_expires_at)>now);
}
export function validMessengerConversationId(value:unknown):value is string{return typeof value==="string"&&/^[A-Za-z0-9_-]{1,250}$/.test(value);}
export function verifiedConversation<T extends {id:string}>(rows:T[],id:string){return rows.find(row=>row.id===id)??null;}
