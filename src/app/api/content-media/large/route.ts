import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {createAdminClient} from "@/lib/supabase/admin";
import {sniffMediaSignature} from "@/lib/media/media-readiness";
import {readImageDimensions} from "@/lib/media/image-dimensions";
import {saveOrReuseBrandMediaAsset} from "@/lib/media/asset-registry";
import {recordStorageTransferEvent} from "@/lib/media/storage-telemetry";
import {checkWorkspaceStorageAllowance,StorageQuotaError} from "@/lib/billing/workspace-usage";

export const runtime="nodejs";
export const maxDuration=60;
const LIMIT=25_000_000;
const STAGING="arstar-media-staging";
const PUBLIC_BUCKET="brandmind-media";
const MIME:Record<string,string>={jpeg:"image/jpeg",png:"image/png",webp:"image/webp",mp4:"video/mp4",mov:"video/quicktime",webm:"video/webm"};
const allowed=Object.values(MIME);
const fail=(error:string,status=400)=>NextResponse.json({error},{status});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request:Request){
 try{
  const supabase=await createClient();
  const {data:{user},error:authError}=await supabase.auth.getUser();
  if(authError||!user)return fail("Authentication required.",401);
  const {data:aal}=await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if(aal?.nextLevel==="aal2"&&aal.currentLevel!=="aal2")return fail("Complete account verification first.",403);
  const input=await request.json();
  const brandId=typeof input?.brandId==="string"?input.brandId:"";
  if(!uuid.test(brandId))return fail("Select a brand.");
  const {data:brand,error:brandError}=await supabase.from("brands").select("id,workspace_id,status").eq("id",brandId).maybeSingle();
  if(brandError||!brand||brand.status==="archived")return fail("Select an active brand.",403);
  const admin=createAdminClient();
  const prefix=brandId+"/"+user.id+"/";
  if(input.action==="prepare"){
   if(!allowed.includes(input.type)||!Number.isSafeInteger(input.size)||input.size<12||input.size>LIMIT)return fail("Choose supported media up to 25 MB.");
   const storageAllowed=await checkWorkspaceStorageAllowance(brand.workspace_id,input.size);
   if(!storageAllowed.ok)return fail(storageAllowed.message,storageAllowed.status);
   const {data:bucket,error:bucketError}=await admin.storage.getBucket(STAGING);
   if(bucketError||!bucket){
    const {error:createError}=await admin.storage.createBucket(STAGING,{public:false,fileSizeLimit:LIMIT,allowedMimeTypes:allowed});
    if(createError&&!/already exists|duplicate/i.test(createError.message))return fail("Private upload storage is unavailable.",503);
   }
   const {data:checked,error:checkError}=await admin.storage.getBucket(STAGING);
   if(checkError||!checked||checked.public||!checked.file_size_limit||Number(checked.file_size_limit)>LIMIT)return fail("Private upload storage configuration is invalid.",503);
   // Remove expired abandoned uploads from this user's own brand prefix only.
   const {data:old}=await admin.storage.from(STAGING).list(prefix.slice(0,-1),{limit:100,sortBy:{column:"created_at",order:"asc"}});
   const cutoff=Date.now()-3*3600*1000;
   const stale=(old??[]).filter(x=>uuid.test(x.name)&&x.created_at&&Date.parse(x.created_at)<cutoff).map(x=>prefix+x.name);
   if(stale.length)await admin.storage.from(STAGING).remove(stale);
   const path=prefix+crypto.randomUUID();
   const {data:signed,error}=await admin.storage.from(STAGING).createSignedUploadUrl(path,{upsert:false});
   if(error||!signed?.token)return fail("Unable to authorize the large upload.",503);
   return NextResponse.json({path,token:signed.token},{headers:{"Cache-Control":"no-store"}});
  }
  if(input.action!=="finish"&&input.action!=="discard")return fail("Invalid upload action.");
  const path=typeof input.path==="string"?input.path:"";
  if(!path.startsWith(prefix)||!uuid.test(path.slice(prefix.length)))return fail("Invalid upload reference.",403);
  const staged=admin.storage.from(STAGING);
  if(input.action==="discard"){await staged.remove([path]);return NextResponse.json({discarded:true});}
  try{
   const {data:file,error}=await staged.download(path);
   if(error||!file)return fail("Staged file is not available. Upload again.",404);
   if(file.size<12||file.size>LIMIT||file.size!==input.size)return fail("The uploaded file size is invalid.");
   const header=new Uint8Array(await file.slice(0,8192).arrayBuffer());
   const signature=sniffMediaSignature(header);
   const type=MIME[signature];
   if(!type||type!==input.type||!allowed.includes(type))return fail("The selected file does not match its declared media format.");
   const dimensions=["jpeg","png","webp"].includes(signature)?readImageDimensions(header,signature as "jpeg"|"png"|"webp"):null;
   if(signature==="png"&&!dimensions)return fail("The PNG header is invalid.");
   if(dimensions&&dimensions.width*dimensions.height>100_000_000)return fail("Image exceeds 100 megapixels.");
   const {data:bucket,error:bucketError}=await admin.storage.getBucket(PUBLIC_BUCKET);
   if(bucketError||!bucket||!bucket.public)return fail("Publishing media storage is unavailable.",503);
   if(bucket.file_size_limit&&file.size>Number(bucket.file_size_limit))return fail("The file exceeds the storage limit.");
   const name=(typeof input.name==="string"?input.name:"media").slice(0,180).replace(/[^a-zA-Z0-9._-]/g,"-")||"media";
   const bytes=new Uint8Array(await file.arrayBuffer());
   if(bytes.byteLength!==file.size||bytes.byteLength>LIMIT)return fail("The uploaded file size is invalid.");
   let saved;
   try{
    saved=await saveOrReuseBrandMediaAsset({
     admin,
     brandId,
     userId:user.id,
     filename:name,
     mimeType:type,
     bytes,
     width:dimensions?.width??null,
     height:dimensions?.height??null,
     source:"content-media-large",
     workspaceId:brand.workspace_id,
     stagedBytesToExclude:file.size,
    });
    await recordStorageTransferEvent({
     admin,
     workspaceId:brand.workspace_id,
     brandId,
     assetId:saved.assetId,
     operation:"upload",
     bytesTransferred:saved.deduplicated?0:file.size,
     cacheStatus:saved.deduplicated?"hit":"origin",
     deliveryChannel:"staging",
    });
   }catch(err){
    if(err instanceof StorageQuotaError)return fail(err.message,err.status);
    return fail("Unable to save the validated media. Check storage capacity.",503);
   }
   return NextResponse.json({url:saved.url,path:saved.path,name,type,size:file.size,width:saved.width,height:saved.height,deduplicated:saved.deduplicated,assetId:saved.assetId});
  }finally{await staged.remove([path]);}
 }catch{return fail("Large media upload could not complete. Try again.",500);}
}
