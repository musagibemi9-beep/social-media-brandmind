import { lookup } from "node:dns/promises";
import * as http from "node:http";
import * as https from "node:https";
import { isIP } from "node:net";

const MAX_BYTES = 2_000_000;
const NETWORK_TIMEOUT = 8_000;

/** Conservative IPv4-only public-web pilot. Never connect to non-global or special-use ranges. */
export function isPublicDiscoveryAddress(address: string): boolean {
  if (isIP(address) !== 4) return false;
  const [a,b,c] = address.split(".").map(Number);
  return !(a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)) || (b === 88 && c === 99))) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
    (a === 203 && b === 0 && c === 113));
}

export function isDiscoveryWebUrl(url: URL): boolean {
  return (url.protocol === "https:" || url.protocol === "http:") &&
    !url.username && !url.password && !url.port &&
    url.hostname.includes(".") && isIP(url.hostname) === 0;
}

type PageResponse = { html: string } | { redirect: string } | null;

async function resolvePublicAddress(hostname: string): Promise<string | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const records = await Promise.race([
      lookup(hostname, { family: 4, all: true }),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("DNS timeout")), 4000); }),
    ]);
    if (!records.length || records.some(record => !isPublicDiscoveryAddress(record.address))) return null;
    return records[0].address;
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Connect to the validated address, not a second DNS resolution. Preserve HTTP Host and TLS hostname. */
export async function readPublicDiscoveryPage(url: URL): Promise<PageResponse> {
  if (!isDiscoveryWebUrl(url)) return null;
  const address = await resolvePublicAddress(url.hostname);
  if (!address) return null;
  return new Promise(resolve => {
    let finished = false;
    let deadline: ReturnType<typeof setTimeout> | undefined;
    const finish = (value: PageResponse) => {
      if (finished) return;
      finished = true;
      if (deadline) clearTimeout(deadline);
      resolve(value);
    };
    const options: https.RequestOptions = {
      hostname: address,
      port: url.protocol === "https:" ? 443 : 80,
      path: url.pathname + url.search,
      method: "GET",
      agent: false,
      headers: { host: url.host, "user-agent": "ARSTARCOM/1.0 public-brand-discovery", accept: "text/html", "accept-encoding": "identity" },
      ...(url.protocol === "https:" ? { servername: url.hostname, rejectUnauthorized: true } : {}),
    };
    const request = (url.protocol === "https:" ? https.request : http.request)(options, response => {
      const status = response.statusCode ?? 0;
      if ([301,302,303,307,308].includes(status)) {
        const location = response.headers.location;
        finish(typeof location === "string" ? { redirect: location } : null);
        response.destroy();
        return;
      }
      const contentType = response.headers["content-type"] ?? "";
      const encoding = response.headers["content-encoding"];
      if (status < 200 || status >= 300 || !contentType.toLowerCase().includes("text/html") ||
        (encoding && encoding !== "identity") || Number(response.headers["content-length"] ?? 0) > MAX_BYTES) {
        finish(null); response.destroy(); return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      response.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > MAX_BYTES) { finish(null); response.destroy(); return; }
        chunks.push(chunk);
      });
      response.on("end", () => finish({ html: Buffer.concat(chunks).toString("utf8") }));
      response.on("error", () => finish(null));
      response.on("aborted", () => finish(null));
    });
    request.on("error", () => finish(null));
    deadline = setTimeout(() => { finish(null); request.destroy(); }, NETWORK_TIMEOUT);
    request.end();
  });
}

/** Bounded public-media import; no cookies, auth headers, URL credentials or unvalidated redirects. */
export type PublicImportResource={mime:string;bytes:Buffer}|{redirect:string}|null;
export async function readPublicImportResource(url:URL):Promise<PublicImportResource>{
 if(!isDiscoveryWebUrl(url)||url.protocol!=="https:"||url.href.length>2048)return null;
 const address=await resolvePublicAddress(url.hostname);if(!address)return null;
 return new Promise(resolve=>{
  let finished=false;let timer:ReturnType<typeof setTimeout>|undefined;
  const finish=(value:PublicImportResource)=>{if(finished)return;finished=true;if(timer)clearTimeout(timer);resolve(value);};
  const request=https.request({hostname:address,port:443,path:url.pathname+url.search,method:"GET",agent:false,servername:url.hostname,rejectUnauthorized:true,headers:{host:url.host,"user-agent":"ARSTARCOM/1.0 public-media-import",accept:"text/html,image/jpeg,image/png,image/webp","accept-encoding":"identity"}},response=>{
   const status=response.statusCode??0;
   if([301,302,303,307,308].includes(status)){const location=response.headers.location;finish(typeof location==="string"?{redirect:location}:null);response.destroy();return;}
   const mime=String(response.headers["content-type"]??"").split(";")[0].trim().toLowerCase();
   const encoding=response.headers["content-encoding"];
   if(status<200||status>=300||!["text/html","image/jpeg","image/png","image/webp"].includes(mime)||(encoding&&encoding!=="identity")||Number(response.headers["content-length"]??0)>MAX_BYTES){finish(null);response.destroy();return;}
   let count=0;const chunks:Buffer[]=[];
   response.on("data",(chunk:Buffer)=>{count+=chunk.length;if(count>MAX_BYTES){finish(null);response.destroy();return;}chunks.push(chunk);});
   response.on("end",()=>finish({mime,bytes:Buffer.concat(chunks)}));response.on("error",()=>finish(null));response.on("aborted",()=>finish(null));
  });
  request.on("error",()=>finish(null));timer=setTimeout(()=>{finish(null);request.destroy();},NETWORK_TIMEOUT);request.end();
 });
}
export async function fetchPublicImportResource(input:URL,maxRedirects=2){
 let url=input;
 for(let hop=0;hop<=Math.max(0,Math.min(2,maxRedirects));hop++){
  const result=await readPublicImportResource(url);
  if(!result)return null;
  if("bytes" in result)return {...result,url};
  try{url=new URL(result.redirect,url);}catch{return null;}
 }
 return null;
}
