import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {fetchPublicImportResource,isDiscoveryWebUrl} from "@/lib/brand/public-discovery-http";
import {extractPageSignals} from "@/lib/brand/brand-discovery";
import {sniffMediaSignature} from "@/lib/media/media-readiness";
import {readImageDimensions} from "@/lib/media/image-dimensions";
export const runtime="nodejs";
export const maxDuration=60;
const json=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{"Cache-Control":"no-store"}});
const signatures:Record<string,string>={jpeg:"image/jpeg",png:"image/png",webp:"image/webp"};
function publicUrl(raw:unknown,base?:URL){
 if(typeof raw!=="string"||raw.length>2048)return null;
 try{const u=new URL(raw,base);u.hash="";return isDiscoveryWebUrl(u)&&u.protocol==="https:"?u:null;}catch{return null;}
}
export async function POST(request:Request){
 try{
  const supabase=await createClient();const {data:claims,error}=await supabase.auth.getClaims();
  if(error||!claims?.claims?.sub)return json({error:"Sign in first."},401);
  const body=await request.json();
  if(typeof body?.brandId!=="string"||body.brandId.length>80)return json({error:"Select a brand."},400);
  const {data:brand,error:brandError}=await supabase.from("brands").select("id,workspace_id,status").eq("id",body.brandId).maybeSingle();
  if(brandError||!brand||brand.status==="archived")return json({error:"Brand unavailable."},404);
  if(process.env.ARSTAR_LINK_IMPORT_PILOT!=="true"||process.env.ARSTAR_LINK_IMPORT_WORKSPACE_ID!==brand.workspace_id)return json({error:"Link media import is not enabled for this brand yet."},503);
  const url=publicUrl(body.url);if(!url)return json({error:"Use a public HTTPS website or image link."},400);
  const source=await fetchPublicImportResource(url);if(!source)return json({error:"This link is unavailable, private or unsupported."},422);
  let title="",description="",image=source;
  if(source.mime==="text/html"){
   const signals=extractPageSignals(source.bytes.toString("utf8"),source.url.href);
   title=String(signals.title??"").slice(0,180);description=String(signals.description??"").slice(0,400);
   const candidate=publicUrl(signals.metadata["og:image:secure_url"]??signals.metadata["og:image"]??signals.metadata["og:image:url"]??signals.metadata["twitter:image"]??signals.metadata["twitter:image:src"],source.url);
   if(!candidate)return json({title,description,image:null});
   const found=await fetchPublicImportResource(candidate);
   if(!found)return json({title,description,image:null});
   image=found;
  }
  const signature=sniffMediaSignature(new Uint8Array(image.bytes.subarray(0,8192)));
  if(!signatures[signature]||signatures[signature]!==image.mime)return json({title,description,image:null});
  const dims=readImageDimensions(new Uint8Array(image.bytes.subarray(0,8192)),signature as "jpeg"|"png"|"webp");
  if(!dims||dims.width*dims.height>36_000_000)return json({title,description,image:null});
  const extension=signature==="jpeg"?"jpg":signature;
  return json({title,description,image:{mime:image.mime,name:"link-image."+extension,data:"data:"+image.mime+";base64,"+image.bytes.toString("base64")}});
 }catch{return json({error:"Unable to read the link."},422);}
}
