import "server-only";

/** Optional pilot, disabled unless all settings and the explicit workspace match. */
export function drivePickerConfig(workspaceId:string|undefined) {
 if(!workspaceId||process.env.ARSTAR_DRIVE_PICKER_PILOT!=="true"||(!(process.env.ARSTAR_DRIVE_PICKER_WORKSPACE_ID??"").split(",").map(id=>id.trim()).includes(workspaceId)&&!(process.env.ARSTAR_CLOUD_ADDITIONAL_PILOT_WORKSPACE_IDS??"").split(",").map(id=>id.trim()).includes(workspaceId)))return null;
 const clientId=process.env.ARSTAR_DRIVE_PICKER_CLIENT_ID?.trim();
 const apiKey=process.env.ARSTAR_DRIVE_PICKER_API_KEY?.trim();
 const appId=process.env.ARSTAR_DRIVE_PICKER_PROJECT_NUMBER?.trim();
 if(!clientId||!apiKey||!appId||!/^\d+$/.test(appId))return null;
 // Browser OAuth client ID, website-restricted API key and project number are public identifiers.
 // Never return an OAuth client secret, refresh token or service account key.
 return {clientId,apiKey,appId,persistent:Boolean(process.env.ARSTAR_DRIVE_OAUTH_CLIENT_SECRET?.trim()&&process.env.SOCIAL_TOKEN_ENCRYPTION_KEY&&process.env.SOCIAL_TOKEN_ENCRYPTION_KEY.length>=32)};
}
