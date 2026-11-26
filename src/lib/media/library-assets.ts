/** Only reuse already-recorded media from this brand's publishing storage. */
export type LibraryAsset={url:string;name:string;mime:string};
const types:Record<string,string>={jpg:"image/jpeg",jpeg:"image/jpeg",png:"image/png",webp:"image/webp",mp4:"video/mp4",mov:"video/quicktime",webm:"video/webm"};
export function libraryAssets(rows:readonly {media_urls:unknown}[],brandId:string,storageOrigin:string):LibraryAsset[]{
 let origin:string;try{origin=new URL(storageOrigin).origin}catch{return []}
 if(!brandId||!/^[a-zA-Z0-9-]+$/.test(brandId))return [];
 const prefix="/storage/v1/object/public/brandmind-media/"+brandId+"/";
 const seen=new Set<string>(),out:LibraryAsset[]=[];
 for(const row of rows){
  if(!Array.isArray(row.media_urls))continue;
  for(const raw of row.media_urls){
   if(typeof raw!=="string"||raw.length>2048)continue;
   try{
    const url=new URL(raw);
    if(url.protocol!=="https:"||url.origin!==origin||url.username||url.password||url.search||url.hash||!url.pathname.startsWith(prefix))continue;
    const parts=decodeURIComponent(url.pathname.slice(prefix.length)).split("/");
    if(parts.length!==2||!parts.every(p=>p&&p!=="."&&p!==".."&&/^[a-zA-Z0-9._-]+$/.test(p)))continue;
    const file=parts[1],mime=types[file.split(".").pop()?.toLowerCase()??""];
    if(!mime||seen.has(url.href))continue;
    seen.add(url.href);out.push({url:url.href,name:file.replace(/^[a-f0-9-]{36}-/i,"").slice(0,120),mime});
    if(out.length>=40)return out;
   }catch{}
  }
 }
 return out;
}
