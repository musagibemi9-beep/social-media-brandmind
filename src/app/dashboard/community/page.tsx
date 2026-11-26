import Link from "next/link";
import CommunityReplyDraft from "@/components/community-reply-draft";
import {normalizeReplies,DEFAULT_REPLIES} from "@/lib/community/reply-templates";
import SocialPlatformIcon from "@/components/social-platform-icon";
import {createClient} from "@/lib/supabase/server";
import {getActiveWorkspace,listMyWorkspacesAndBrands} from "@/lib/workspaces/workspace-service";
import {publicSourceUrl} from "@/lib/content/create-hub";
export const dynamic="force-dynamic";
const size=25;
const metric=(value:unknown)=>typeof value==="number"&&Number.isFinite(value)&&value>=0?value.toLocaleString("en-UG"):"—";
export default async function CommunityPage({searchParams}:{searchParams:Promise<{brand?:string;channel?:string;page?:string}>}){
 const p=await searchParams,db=await createClient();
 const {data:auth,error}=await db.auth.getClaims();
 if(error||!auth?.claims?.sub)return <main>Sign in to view community activity.</main>;
 const {data:profile}=await db.auth.getUser();
 const templates=[...DEFAULT_REPLIES,...normalizeReplies(profile.user?.user_metadata.arstar_saved_replies).filter(t=>!DEFAULT_REPLIES.some(d=>d.id===t.id))];
 const workspace=await getActiveWorkspace(await listMyWorkspacesAndBrands()),brands=(workspace?.brands??[]).filter(b=>b.status!=="archived");
 const selected=p.brand?brands.find(b=>b.id===p.brand):brands[0];
 if(!selected)return <main className="ar-workspace-directory"><h1>Community</h1><p>{p.brand?"Brand unavailable.":"Create a brand to review community activity."}</p><Link href="/dashboard/brands">Manage brands</Link></main>;
 const {data:accounts,error:accountError}=await db.from("social_accounts").select("id,platform,account_name,username").eq("brand_id",selected.id).order("created_at",{ascending:false});
 const channel=(accounts??[]).find(a=>a.id===p.channel);
 const rawPage=Number(p.page),page=Number.isSafeInteger(rawPage)&&rawPage>0?Math.min(rawPage,1000):1;
 let query=db.from("social_post_archive").select("id,caption,permalink,platform,published_at,metrics,social_account_id",{count:"exact"}).eq("brand_id",selected.id);
 if(channel)query=query.eq("social_account_id",channel.id);
 const {data:posts,error:postError,count}=await query.order("published_at",{ascending:false,nullsFirst:false}).order("id",{ascending:false}).range((page-1)*size,page*size-1);
 const href=(n:number)=>"/dashboard/community?"+new URLSearchParams({brand:selected.id,page:String(n),...(channel?{channel:channel.id}:{})}).toString();
 const accountNames=new Map((accounts??[]).map(a=>[a.id,a.account_name||a.username||a.platform]));
 return <main className="ar-workspace-directory ar-community-page"><header className="ar-directory-heading"><div><h1>Community</h1><p className="text-xs">Review engagement and customer conversations.</p></div><Link href={"/dashboard/crm/inbox?brand="+encodeURIComponent(selected.id)}>Customer inbox</Link></header>
 <nav className="ar-create-tabs" aria-label="Community sections"><Link href={href(1)} aria-current="page">Post engagement</Link><Link href={"/dashboard/crm/inbox?brand="+encodeURIComponent(selected.id)}>Messages</Link></nav>
 <div className="ar-create-toolbar"><form method="get"><label>Brand <select name="brand" defaultValue={selected.id}>{brands.map(b=><option value={b.id} key={b.id}>{b.name}</option>)}</select></label><label>Channel <select name="channel" defaultValue={channel?.id??""}><option value="">All channels</option>{(accounts??[]).map(a=><option value={a.id} key={a.id}>{a.account_name||a.username||a.platform} · {a.platform}</option>)}</select></label><button>Filter</button><Link href={"/dashboard/community?brand="+encodeURIComponent(selected.id)}>Clear</Link></form><Link href="/dashboard/social-history">Import posts</Link></div>
 <p className="ar-create-count">Imported post metrics · {count??"—"} records. Comment text, mentions and replies are not synced here; use the original post to review them.</p>
 {accountError&&<p role="alert">Channel list unavailable.</p>}
 {postError?<p role="alert">Engagement records unavailable.</p>:!posts?.length?<div className="ar-create-empty"><h2>No imported posts</h2><p>Import supported social history before reviewing engagement.</p><Link href="/dashboard/social-history">Open social history</Link></div>:<div className="ar-community-table"><table><thead><tr><th>Post</th><th>Likes</th><th>Comments</th><th>Shares</th><th>Review</th></tr></thead><tbody>{posts.map(post=>{const m=post.metrics&&typeof post.metrics==="object"?post.metrics as Record<string,unknown>:{};const url=publicSourceUrl(post.permalink);return <tr key={post.id}><td><div className="ar-community-post"><SocialPlatformIcon platform={post.platform} size={17}/><div><strong>{post.caption||"Media post"}</strong><small>{accountNames.get(post.social_account_id)??post.platform} · {post.published_at?new Date(post.published_at).toLocaleDateString("en-UG",{timeZone:"Africa/Kampala"}):"Date unavailable"}</small></div></div></td><td>{metric(m.likes)}</td><td>{metric(m.comments)}</td><td>{metric(m.shares)}</td><td>{url?<a href={url} target="_blank" rel="noopener noreferrer">Open post</a>:"—"}</td></tr>})}</tbody></table></div>}
 {count!==null&&count>size&&<nav className="ar-create-toolbar" aria-label="Engagement pages">{page>1&&<Link href={href(page-1)}>Previous</Link>}<span>{page} / {Math.ceil(count/size)}</span>{page*size<count&&page<1000&&<Link href={href(page+1)}>Next</Link>}</nav>}
 <CommunityReplyDraft templates={templates}/>
 <details className="ar-settings-content"><summary>Comments and mentions availability</summary><p>Individual comment and mention retrieval, direct replies and provider synchronization require separate permissions and implementation. The customer inbox currently shows stored WhatsApp conversations.</p></details>
 </main>;
}
