import "server-only";
export function oneDrivePickerConfig(workspaceId:string|undefined){
 if(!workspaceId||process.env.ARSTAR_ONEDRIVE_PILOT!=="true"||process.env.ARSTAR_ONEDRIVE_WORKSPACE_ID!==workspaceId)return null;
 const clientId=process.env.ARSTAR_ONEDRIVE_CLIENT_ID?.trim();
 return clientId&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clientId)?{clientId,persistent:Boolean(process.env.ARSTAR_ONEDRIVE_CLIENT_SECRET?.trim()&&process.env.SOCIAL_TOKEN_ENCRYPTION_KEY&&process.env.SOCIAL_TOKEN_ENCRYPTION_KEY.length>=32)}:null;
}
