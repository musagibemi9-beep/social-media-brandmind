import "server-only";
export function adobeExpressConfig(workspaceId:string|undefined){
 if(!workspaceId||process.env.ARSTAR_ADOBE_EXPRESS_PILOT!=="true"||process.env.ARSTAR_ADOBE_EXPRESS_WORKSPACE_ID!==workspaceId)return null;
 const clientId=process.env.ARSTAR_ADOBE_EXPRESS_CLIENT_ID?.trim();
 return clientId&&/^[a-zA-Z0-9_-]{8,160}$/.test(clientId)?{clientId,appName:"ARSTARCOM"}:null;
}
