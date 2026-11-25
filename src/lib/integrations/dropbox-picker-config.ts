import "server-only";
export function dropboxPickerConfig(workspaceId:string|undefined){
 if(!workspaceId||process.env.ARSTAR_DROPBOX_PICKER_PILOT!=="true"||process.env.ARSTAR_DROPBOX_PICKER_WORKSPACE_ID!==workspaceId)return null;
 const appKey=process.env.ARSTAR_DROPBOX_PICKER_APP_KEY?.trim();
 return appKey&&/^[a-zA-Z0-9_-]{5,128}$/.test(appKey)?{appKey}:null;
}
