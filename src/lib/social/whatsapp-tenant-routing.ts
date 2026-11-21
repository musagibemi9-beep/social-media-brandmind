import type {WhatsAppInboundChange} from "./whatsapp-inbound";
type Candidate={
 id:unknown;brand_id:unknown;waba_id:unknown;phone_number_id:unknown;
 status:unknown;verified_at:unknown;
};
/** Fails closed: the request's WABA and phone must identify exactly one
 * previously verified business connection. Never trust user-supplied brand IDs.
 */
export function resolveVerifiedWhatsAppTenant(
 candidates:Candidate[]|null,
 change:Pick<WhatsAppInboundChange,"wabaId"|"phoneNumberId">,
):{id:string;brand_id:string}|null{
 if(!Array.isArray(candidates)||candidates.length!==1)return null;
 const candidate=candidates[0];
 if(typeof candidate.id!=="string"||typeof candidate.brand_id!=="string"||
    candidate.waba_id!==change.wabaId||candidate.phone_number_id!==change.phoneNumberId||
    candidate.status!=="connected"||typeof candidate.verified_at!=="string"||
    !Number.isFinite(Date.parse(candidate.verified_at)))return null;
 return {id:candidate.id,brand_id:candidate.brand_id};
}
