import "server-only";
export function canvaConfig(workspaceId:string|undefined){
 if(!workspaceId||process.env.ARSTAR_CANVA_PILOT!=="true"||(!(process.env.ARSTAR_CANVA_WORKSPACE_ID??"").split(",").map(id=>id.trim()).includes(workspaceId)&&!(process.env.ARSTAR_CLOUD_ADDITIONAL_PILOT_WORKSPACE_IDS??"").split(",").map(id=>id.trim()).includes(workspaceId)))return null;
 const clientId=process.env.ARSTAR_CANVA_CLIENT_ID?.trim();
 if(!clientId||!process.env.ARSTAR_CANVA_CLIENT_SECRET?.trim()||(process.env.SOCIAL_TOKEN_ENCRYPTION_KEY?.length??0)<32)return null;
 return {clientId};
}
