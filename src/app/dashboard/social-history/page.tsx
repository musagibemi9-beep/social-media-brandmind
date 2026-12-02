import PostCardMedia from "@/components/post-card-media";
import { groupPostsByDay } from "@/lib/content/group-posts-by-day";
import Link from "next/link";
import AppIcon from "@/components/app-icon";
import SocialPlatformIcon from "@/components/social-platform-icon";
import {createClient} from "@/lib/supabase/server";
import {getActiveWorkspace,listMyWorkspacesAndBrands} from "@/lib/workspaces/workspace-service";
import ImportHistoryButton from "./import-button";

export const metadata={title:"Social history | ARSTARCOM"};
type ArchivedPost={id:string;caption:string;permalink:string|null;media_url:string|null;platform:string;published_at:string|null;metrics:Record<string,number|null>;social_account_id:string};
function metric(value:number|null|undefined){return typeof value==="number"?value.toLocaleString("en-UG"):"—"}
export default async function SocialHistoryPage({searchParams}:{searchParams:Promise<{brand?:string;page?:string}>}){
 const params=await searchParams,supabase=await createClient();
 const {data:claims}=await supabase.auth.getClaims();
 if(!claims?.claims?.sub)return <main className="p-8">Sign in to view your social posts.</main>;
 const workspaces=await listMyWorkspacesAndBrands(),workspace=await getActiveWorkspace(workspaces);
 const brandIds=(workspace?.brands??[]).map(b=>b.id);
 const brandId=params.brand&&brandIds.includes(params.brand)?params.brand:"";
 const ids=brandId?[brandId]:brandIds;const page=Math.max(1,Math.min(100,Number(params.page)||1));const size=36;
 const [{data:accounts,error:accountError},{data:posts,error:postError,count}]=await Promise.all([
  brandIds.length?supabase.from("social_accounts").select("id,brand_id,platform,account_name,username,status,metadata").in("brand_id",brandIds).order("created_at",{ascending:true}):Promise.resolve({data:[],error:null}),
  ids.length?supabase.from("social_post_archive").select("id,caption,permalink,media_url,platform,published_at,metrics,social_account_id",{count:"exact"}).in("brand_id",ids).order("published_at",{ascending:false,nullsFirst:false}).order("id",{ascending:false}).range((page-1)*size,page*size-1):Promise.resolve({data:[],error:null,count:0})
 ]);
 const connected=(accounts??[]).filter(a=>a.status==="connected"&&!((a.metadata??{}) as Record<string,unknown>).brandmindArchived);
 const supported=connected.filter(a=>["facebook","instagram","bluesky","youtube"].includes(a.platform));
 const items=(posts??[]) as ArchivedPost[];const total=count??0;
 return <main className="bm-social-history min-h-screen bg-[#f7f8fa] px-4 py-7 text-slate-900 sm:px-7">
  <div className="mx-auto max-w-6xl">
   <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
    <div><h1 className="text-2xl font-semibold">Social history</h1></div>
    <Link href="/dashboard/analytics" className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium"><AppIcon name="chart-no-axes-column" size={15}/> View analytics</Link>
   </header>
   <section className="mb-5 rounded-md border border-slate-200 bg-white p-4">
    <h2 className="text-base font-semibold">Connected social accounts</h2>
    
    {accountError?<p role="alert" className="text-sm text-red-700">Could not load accounts.</p>:supported.length?<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{supported.map(a=><div key={a.id} className="flex flex-col gap-2 rounded-md border border-slate-200 p-3">
      <div className="flex items-center gap-2.5"><SocialPlatformIcon platform={a.platform} size={18}/><div><p className="text-sm font-semibold">{a.account_name||a.username||a.platform}</p><p className="text-xs capitalize text-slate-500">{a.platform} · {workspace?.brands.find(b=>b.id===a.brand_id)?.name||"Brand"}</p></div></div>
      <ImportHistoryButton brandId={a.brand_id} accountId={a.id} platform={a.platform}/>
    </div>)}</div>:<p className="text-sm text-slate-600">Connect a Facebook Page, Instagram professional account, Bluesky profile or YouTube channel to import existing posts. <Link href="/dashboard/social-accounts" className="font-semibold text-blue-700 underline">Connect accounts</Link></p>}
    {connected.some(a=>!["facebook","instagram","bluesky"].includes(a.platform))&&<p className="mt-3 text-xs text-slate-500">Historical import for other connected platforms is being developed.</p>}
   </section>
   <section className="mb-3 flex flex-wrap items-center justify-between gap-3">
    <h2 className="text-base font-semibold">Imported posts <span className="text-slate-500">({total})</span></h2>
    <form method="get" className="flex items-center gap-2"><label htmlFor="history-brand" className="text-xs text-slate-600">Brand</label><select id="history-brand" name="brand" defaultValue={brandId} className="rounded-md border border-slate-300 bg-white p-2 text-sm"><option value="">All brands</option>{(workspace?.brands??[]).map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select><button className="inline-flex items-center gap-1.5 rounded-md bg-[#3157d5] px-3 py-2 text-xs font-semibold text-white"><AppIcon name="filter" size={13}/> Filter</button></form>
   </section>
   {postError?<p role="alert" className="rounded-md bg-red-50 p-4 text-red-700">Unable to load imported posts.</p>:!items.length?<div className="rounded-md border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">No posts available yet. Connected accounts are checked automatically; you can also choose Sync now.</div>:<div className="ar-post-groups">{groupPostsByDay(items,post=>post.published_at).map(group=><section key={group.key} className="ar-post-day"><h3>{group.label}</h3><div className="ar-post-grid">{group.items.map(post=><article key={post.id} className="ar-history-post overflow-hidden rounded-md border border-slate-200 bg-white"><PostCardMedia media={post.media_url?[post.media_url]:[]}/>
    <div className="p-3"><div className="flex justify-between gap-2 text-xs text-slate-500"><span className="capitalize">{post.platform}</span><time>{post.published_at?new Date(post.published_at).toLocaleDateString("en-UG"):"Date unavailable"}</time></div>
    <p className="mt-2 line-clamp-2 whitespace-pre-wrap text-xs text-slate-800">{post.caption||"Media post"}</p>
    <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-center"><div><strong className="block text-sm">{metric(post.metrics?.likes)}</strong><small className="text-xs text-slate-500">Likes</small></div><div><strong className="block text-sm">{metric(post.metrics?.comments)}</strong><small className="text-xs text-slate-500">Comments</small></div><div><strong className="block text-sm">{metric(post.metrics?.shares)}</strong><small className="text-xs text-slate-500">Shares</small></div></div>
    {post.permalink&&<a href={post.permalink} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-blue-700"><AppIcon name="external-link" size={13}/> View post</a>}
    </div>
  </article>)}</div></section>)}</div>}
  {total>size&&<nav aria-label="Imported post pages" className="mt-5 flex items-center justify-center gap-3 text-sm">{page>1&&<Link href={`?page=${page-1}${brandId?"&brand="+encodeURIComponent(brandId):""}`}>Previous</Link>}<span>Page {page} / {Math.ceil(total/size)}</span>{page*size<total&&<Link href={`?page=${page+1}${brandId?"&brand="+encodeURIComponent(brandId):""}`}>Next</Link>}</nav>}
  
 </div>
 </main>;
}
