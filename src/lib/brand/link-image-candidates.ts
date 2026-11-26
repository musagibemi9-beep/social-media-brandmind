/** Bounded HTML candidate discovery; no HTML execution and no network access here. */
function attributes(tag:string){
 const result:Record<string,string>={};
 for(const m of tag.matchAll(/\b([a-zA-Z][\w:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g)){
  result[m[1].toLowerCase()]=(m[2]??m[3]??m[4]??"").replace(/&amp;/gi,"&").replace(/&quot;/gi,'"').replace(/&#39;/gi,"'");
 }
 return result;
}
export function linkImageCandidates(html:string,base:URL,limit=6):URL[]{
 const maximum=Number.isFinite(limit)?Math.max(0,Math.min(6,Math.trunc(limit))):0;
 if(!maximum)return [];
 const metadata:string[]=[],images:string[]=[];
 const source=html.slice(0,2_000_000).replace(/<!--[\s\S]*?-->|<script\b[\s\S]*?<\/script\s*>|<style\b[\s\S]*?<\/style\s*>/gi,"");
 for(const m of source.matchAll(/<meta\b[^>]{0,4096}>|<img\b[^>]{0,4096}>/gi)){
  const a=attributes(m[0]);
  if(/^<meta/i.test(m[0])){
   if(["og:image","og:image:url","og:image:secure_url","twitter:image","twitter:image:src"].includes((a.property??a.name??"").toLowerCase())&&a.content)metadata.push(a.content);
  }else if(images.length<40){
   if((a.width&&Number(a.width)<100)||(a.height&&Number(a.height)<100))continue;
   const url=a["data-src"]||a.src;if(url)images.push(url);
  }
  if(metadata.length>=40)break;
 }
 const out:URL[]=[],seen=new Set<string>();
 for(const raw of [...metadata,...images]){
  if(raw.length>2048)continue;
  try{const u=new URL(raw,base);u.hash="";if(u.protocol!=="https:"||u.username||u.password||u.port||!u.hostname.includes(".")||seen.has(u.href))continue;seen.add(u.href);out.push(u);if(out.length>=maximum)break;}catch{}
 }
 return out;
}
