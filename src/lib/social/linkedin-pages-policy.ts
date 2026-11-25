import {normalizeSocialScopes} from "./social-scopes";
export const LINKEDIN_PAGE_SCOPES=["rw_organization_admin","w_organization_social"] as const;
export function hasLinkedInPageScopes(value:unknown){const scopes=normalizeSocialScopes(value);return LINKEDIN_PAGE_SCOPES.every(s=>scopes.includes(s))}
export function linkedInAdminPages(value:unknown):string[]{
 if(!Array.isArray(value))return [];
 return [...new Set(value.flatMap(row=>{
 if(!row||typeof row!=="object"||row.role!=="ADMINISTRATOR"||row.state!=="APPROVED")return [];
 const urn=row.organizationTarget??row.organization;
 return typeof urn==="string"&&/^urn:li:organization:\d+$/.test(urn)?[urn.slice("urn:li:organization:".length)]:[];
 }))];
}
