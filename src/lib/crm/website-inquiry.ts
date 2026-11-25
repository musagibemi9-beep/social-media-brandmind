import {inboxUuid} from "./inbox-navigation";
export function safeEmail(value:unknown):value is string{
 return typeof value==="string"&&value.length<=254&&/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(value);
}
export function parseWebsiteInquiry(value:unknown){
 if(!value||typeof value!=="object"||Array.isArray(value))return null;
 const p=value as Record<string,unknown>;
 const field=(name:string,max:number,min=0)=>{const v=p[name];if(typeof v!=="string")return min===0&&v===undefined?"":null;const s=v.trim();return s.length>=min&&s.length<=max&&!/\u0000/.test(s)?s:null;};
 const name=field("name",140,2),email=field("email",254,3),company=field("company",140),message=field("message",3000,1);
 if(!inboxUuid(p.submissionId)||p.consent!==true||!name||!safeEmail(email)||company===null||!message)return null;
 return {submissionId:p.submissionId,name,email:email.toLowerCase(),company,message,consent:true};
}
