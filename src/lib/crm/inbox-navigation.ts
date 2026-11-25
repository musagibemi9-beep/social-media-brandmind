export const INBOX_STATES=["all","open","pending","resolved","archived"] as const;
export type InboxState=typeof INBOX_STATES[number];
export function inboxState(value:unknown):InboxState{
 return typeof value==="string"&&(INBOX_STATES as readonly string[]).includes(value)?value as InboxState:"all";
}
export function inboxPage(value:unknown):number{
 if(typeof value!=="string"||!/^\d{1,4}$/.test(value))return 1;
 return Math.max(1,Math.min(1000,Number(value)));
}
export function inboxUuid(value:unknown):value is string{
 return typeof value==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
export function inboxHref(input:{brand:string;state?:InboxState;page?:number;conversation?:string}){
 const q=new URLSearchParams({brand:input.brand});
 if(input.state&&input.state!=="all")q.set("state",input.state);
 if(input.page&&input.page>1)q.set("page",String(input.page));
 if(input.conversation)q.set("conversation",input.conversation);
 return "/dashboard/crm/inbox?"+q.toString();
}
