import Link from "next/link";
import AppIcon from "@/components/app-icon";
import PostCardMedia from "@/components/post-card-media";
import CommunityReplyDraft from "@/components/community-reply-draft";
import {normalizeReplies,DEFAULT_REPLIES} from "@/lib/community/reply-templates";
import SocialPlatformIcon from "@/components/social-platform-icon";
import {createClient} from "@/lib/supabase/server";
import {getActiveWorkspace,listMyWorkspacesAndBrands} from "@/lib/workspaces/workspace-service";
import {publicSourceUrl} from "@/lib/content/create-hub";
import {createCrmLead} from "@/app/dashboard/crm/actions";
export const dynamic="force-dynamic";
const size=25;
const metric=(value:unknown)=>typeof value==="number"&&Number.isFinite(value)&&value>=0?value.toLocaleString("en-UG"):"—";
export default async function CommunityPage({searchParams}:{searchParams:Promise<{brand?:string;channel?:string;page?:string;leadStatus?:string}>}){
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
 let query=db.from("social_post_archive").select("id,caption,permalink,platform,published_at,metrics,social_account_id,media_url",{count:"exact"}).eq("brand_id",selected.id);
 if(channel)query=query.eq("social_account_id",channel.id);
 const {data:posts,error:postError,count}=await query.order("published_at",{ascending:false,nullsFirst:false}).order("id",{ascending:false}).range((page-1)*size,page*size-1);
 const href=(n:number)=>"/dashboard/community?"+new URLSearchParams({brand:selected.id,page:String(n),...(channel?{channel:channel.id}:{})}).toString();
 const accountNames=new Map((accounts??[]).map(a=>[a.id,a.account_name||a.username||a.platform]));
 return <main className="ar-flow-page ar-community-page ar-community-flow"><header className="ar-flow-heading"><div><h1>Community</h1><p>Review content engagement and customer conversations.</p></div><Link href={"/dashboard/crm/inbox?brand="+encodeURIComponent(selected.id)} className="ar-flow-primary"><AppIcon name="message-circle" size={18}/> Customer inbox</Link></header>
 <nav className="ar-create-tabs" aria-label="Community sections"><Link href={href(1)} aria-current="page">Post engagement</Link><Link href={"/dashboard/crm/inbox?brand="+encodeURIComponent(selected.id)}>Messages</Link></nav>
 <div className="ar-create-toolbar"><form method="get"><label>Brand <select name="brand" defaultValue={selected.id}>{brands.map(b=><option value={b.id} key={b.id}>{b.name}</option>)}</select></label><label>Channel <select name="channel" defaultValue={channel?.id??""}><option value="">All channels</option>{(accounts??[]).map(a=><option value={a.id} key={a.id}>{a.account_name||a.username||a.platform} · {a.platform}</option>)}</select></label><button>Filter</button><Link href={"/dashboard/community?brand="+encodeURIComponent(selected.id)}>Clear</Link></form><div className="flex flex-wrap items-center gap-3"><Link href={"/dashboard/analytics?brand="+encodeURIComponent(selected.id)}>Analytics</Link><Link href={"/dashboard/content-studio?brandId="+encodeURIComponent(selected.id)}>New post</Link><Link href={"/dashboard/content?brand="+encodeURIComponent(selected.id)}>Content library</Link><Link href="/dashboard/social-history">Import posts</Link></div></div>
 <p className="ar-create-count">Imported metrics · {count??"—"} posts · open natively for comments.</p>
 {p.leadStatus&&<p role="status" className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">{p.leadStatus==="created"?"Social responder saved to CRM leads.":p.leadStatus==="invalid"?"Enter a contact name and phone or email.":"Could not save lead."}{" "}<Link className="font-semibold text-blue-700 underline" href={"/dashboard/crm?view=leads&brand="+encodeURIComponent(selected.id)}>Open CRM pipeline</Link></p>}
 <details className="ar-flow-secondary" open={p.leadStatus==="invalid"||undefined}><summary>Capture social responder as CRM lead</summary>
  <form action={createCrmLead} className="mt-3 grid gap-3 sm:grid-cols-2">
   <input type="hidden" name="brandId" value={selected.id}/>
   <input type="hidden" name="source" value="social"/>
   <input type="hidden" name="returnTo" value={"/dashboard/community?brand="+encodeURIComponent(selected.id)}/>
   <label className="grid gap-1 text-xs font-semibold">Contact name *<input name="contactName" required minLength={2} maxLength={140} placeholder="Name or handle" className="rounded border border-slate-300 px-3 py-2 text-sm font-normal"/></label>
   <label className="grid gap-1 text-xs font-semibold">Phone or WhatsApp<input name="phone" maxLength={40} placeholder="+256..." className="rounded border border-slate-300 px-3 py-2 text-sm font-normal"/></label>
   <label className="grid gap-1 text-xs font-semibold">Email<input type="email" name="email" maxLength={254} placeholder="name@example.com" className="rounded border border-slate-300 px-3 py-2 text-sm font-normal"/></label>
   <label className="grid gap-1 text-xs font-semibold">Post context / inquiry note<input name="notes" maxLength={400} placeholder="Commented or messaged from social post" className="rounded border border-slate-300 px-3 py-2 text-sm font-normal"/></label>
   <div className="sm:col-span-2"><button type="submit" className="ar-flow-primary">Save to CRM leads</button></div>
  </form>
 </details>
 {accountError&&<p role="alert">Channel list unavailable.</p>}
 {postError?<p role="alert">Engagement records unavailable.</p>:!posts?.length?<div className="ar-create-empty"><h2>No imported posts</h2><p>Import supported social history before reviewing engagement.</p><Link href="/dashboard/social-history">Open social history</Link></div>:<section className="ar-flow-panel ar-community-feed" aria-label="Imported post engagement">{posts.map(post=>{const m=post.metrics&&typeof post.metrics==="object"?post.metrics as Record<string,unknown>:{};const url=publicSourceUrl(post.permalink);return <article key={post.id} className="ar-community-feed-row"><div className="ar-community-feed-thumb">{post.media_url?<PostCardMedia media={[post.media_url]}/>:<AppIcon name="message-circle" size={22}/>}</div><div className="ar-community-feed-copy"><small><SocialPlatformIcon platform={post.platform} size={16}/>{accountNames.get(post.social_account_id)??post.platform} · {post.published_at?new Date(post.published_at).toLocaleDateString("en-UG",{timeZone:"Africa/Kampala"}):"Date unavailable"}</small><strong>{post.caption||"Media post"}</strong><div className="ar-community-feed-metrics"><span><AppIcon name="heart" size={15}/>{metric(m.likes)} likes</span><span><AppIcon name="message-circle" size={15}/>{metric(m.comments)} comments</span><span>{metric(m.shares)} shares</span></div></div>{url?<a href={url} target="_blank" rel="noopener noreferrer" className="ar-community-review">Open post</a>:<small>Link unavailable</small>}</article>})}</section>}
 {count!==null&&count>size&&<nav className="ar-create-toolbar" aria-label="Engagement pages">{page>1&&<Link href={href(page-1)}>Previous</Link>}<span>{page} / {Math.ceil(count/size)}</span>{page*size<count&&page<1000&&<Link href={href(page+1)}>Next</Link>}</nav>}
 <details className="ar-flow-secondary"><summary>Prepare a reply draft</summary><CommunityReplyDraft templates={templates}/></details>
 <details className="ar-settings-content"><summary>Comments and mentions availability</summary><p>Individual comment and mention retrieval, direct replies and provider synchronization require separate permissions and implementation. The customer inbox currently shows stored WhatsApp conversations.</p></details>
 </main>;
}
