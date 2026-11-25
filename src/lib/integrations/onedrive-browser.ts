const GRAPH="https://graph.microsoft.com/v1.0";
const AUTH="https://login.microsoftonline.com/common/oauth2/v2.0";
const SCOPE="https://graph.microsoft.com/Files.Read";
export type OneDriveItem={id:string;name:string;size:number;folder?:object;file?:{mimeType?:string}};
const b64=(bytes:Uint8Array)=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
export function validGraphPage(value:string){
 try{const u=new URL(value);return u.origin==="https://graph.microsoft.com"&&u.pathname.startsWith("/v1.0/")&&!u.username&&!u.password;}catch{return false;}
}
export function validDownload(value:string){
 try{const u=new URL(value);const h=u.hostname;return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&(h.endsWith(".sharepoint.com")||h.endsWith(".1drv.com")||h.endsWith(".onedrive.com")||h==="onedrive.live.com");}catch{return false;}
}
export async function authorizeOneDrive(clientId:string,signal:AbortSignal){
 const popup=window.open("about:blank","arstar-onedrive-"+crypto.randomUUID(),"popup,width=520,height=680");
 if(!popup)throw Error("Allow the Microsoft sign-in popup.");
 const verifier=b64(crypto.getRandomValues(new Uint8Array(32))),state=b64(crypto.getRandomValues(new Uint8Array(24)));
 const redirect=location.origin+"/cloud/onedrive-callback.html";
 try{
  const challenge=b64(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier))));
  if(signal.aborted)throw Error("Connection cancelled.");
  const code=await new Promise<string>((resolve,reject)=>{
   const cleanup=()=>{window.removeEventListener("message",listener);signal.removeEventListener("abort",cancel);clearInterval(poll);clearTimeout(timer);};
   const fail=()=>{cleanup();reject(Error("Microsoft sign-in cancelled or unavailable."));};
   const cancel=()=>fail();
   const listener=(e:MessageEvent)=>{
    if(e.origin!==location.origin||e.source!==popup||e.data?.type!=="arstar-onedrive-auth"||e.data.state!==state)return;
    if(e.data.error||typeof e.data.code!=="string"){fail();return;}
    cleanup();resolve(e.data.code);
   };
   const poll=window.setInterval(()=>{if(popup.closed)fail();},500),timer=window.setTimeout(fail,120000);
   window.addEventListener("message",listener);signal.addEventListener("abort",cancel,{once:true});
   popup.location.href=AUTH+"/authorize?"+new URLSearchParams({client_id:clientId,response_type:"code",redirect_uri:redirect,response_mode:"fragment",scope:SCOPE,state,code_challenge:challenge,code_challenge_method:"S256",prompt:"select_account"});
  });
  const response=await fetch(AUTH+"/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:clientId,grant_type:"authorization_code",code,redirect_uri:redirect,code_verifier:verifier,scope:SCOPE}),signal,cache:"no-store",credentials:"omit",redirect:"error"});
  const data=await response.json();
  if(!response.ok||typeof data.access_token!=="string"||String(data.token_type).toLowerCase()!=="bearer")throw Error("Microsoft authorization failed.");
  return data.access_token as string;
 }finally{popup.close();}
}
async function graph(token:string,url:string,signal:AbortSignal){
 if(!validGraphPage(url))throw Error("Unexpected Microsoft API URL.");
 const r=await fetch(url,{headers:{Authorization:"Bearer "+token},signal,cache:"no-store",credentials:"omit",redirect:"error"});
 if(!r.ok)throw Error(r.status===401?"Microsoft session expired. Reconnect.":"OneDrive request failed.");
 return r.json();
}
export async function oneDriveList(token:string,folder:string|null,next:string|null,signal:AbortSignal){
 const url=next??(GRAPH+(folder?"/me/drive/items/"+encodeURIComponent(folder):"/me/drive/root")+"/children?$select=id,name,size,folder,file&$top=50");
 const data=await graph(token,url,signal);
 return {items:(Array.isArray(data.value)?data.value:[]).filter((i:OneDriveItem)=>typeof i?.id==="string"&&typeof i?.name==="string") as OneDriveItem[],next:typeof data["@odata.nextLink"]==="string"&&validGraphPage(data["@odata.nextLink"])?data["@odata.nextLink"] as string:null};
}
export async function oneDriveDownload(token:string,id:string,types:readonly string[],maxBytes:number,signal:AbortSignal){
 const data=await graph(token,GRAPH+"/me/drive/items/"+encodeURIComponent(id)+"?$select=id,name,size,file,@microsoft.graph.downloadUrl",signal);
 const type=data.file?.mimeType,size=data.size,url=data["@microsoft.graph.downloadUrl"];
 if(typeof type!=="string"||!types.includes(type)||!Number.isSafeInteger(size)||size<=0||size>maxBytes||typeof url!=="string"||!validDownload(url))throw Error("Unsupported file or download.");
 const r=await fetch(url,{signal,credentials:"omit",referrerPolicy:"no-referrer",cache:"no-store",redirect:"error"});
 if(!r.ok||!r.body)throw Error("Download unavailable.");
 const reader=r.body.getReader(),parts:Uint8Array<ArrayBuffer>[]=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>maxBytes){await reader.cancel();throw Error("File too large.");}parts.push(new Uint8Array(value));}}finally{reader.releaseLock();}
 if(total!==size)throw Error("File changed.");
 return new File(parts,String(data.name||"OneDrive file").replace(/[\\/\u0000-\u001f]/g,"_").slice(0,180),{type});
}
