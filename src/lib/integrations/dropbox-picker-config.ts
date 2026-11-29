import "server-only";
export function dropboxPickerConfig(workspaceId:string|undefined){
 if(!workspaceId||process.env.ARSTAR_DROPBOX_PICKER_PILOT!=="true"||(!(process.env.ARSTAR_DROPBOX_PICKER_WORKSPACE_ID??"").split(",").map(id=>id.trim()).includes(workspaceId)&&!(process.env.ARSTAR_CLOUD_ADDITIONAL_PILOT_WORKSPACE_IDS??"").split(",").map(id=>id.trim()).includes(workspaceId)))return null;
 const appKey=process.env.ARSTAR_DROPBOX_PICKER_APP_KEY?.trim();
 return appKey&&/^[a-zA-Z0-9_-]{5,128}$/.test(appKey)?{appKey}:null;
}
