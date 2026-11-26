import Link from "next/link";
import {redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import {normalizeReplies,DEFAULT_REPLIES} from "@/lib/community/reply-templates";
async function saveReply(form:FormData){
 "use server";
 const db=await createClient();const {data}=await db.auth.getUser();if(!data.user)redirect("/login");
 const existing=normalizeReplies(data.user.user_metadata.arstar_saved_replies);
 const rawId=form.get("id"),title=form.get("title"),body=form.get("body");
 const id=typeof rawId==="string"&&existing.some(x=>x.id===rawId)?rawId:crypto.randomUUID();
 if(typeof title!=="string"||typeof body!=="string"||!title.trim()||!body.trim()||title.length>80||body.length>500)redirect("/dashboard/settings/replies?status=invalid");
 const next=normalizeReplies([...existing.filter(x=>x.id!==id),{id,title,body}]);
 if(!next.some(x=>x.id===id))redirect("/dashboard/settings/replies?status=limit");
 const {error}=await db.auth.updateUser({data:{arstar_saved_replies:next}});
 redirect("/dashboard/settings/replies?status="+(error?"failed":"saved"));
}
async function removeReply(form:FormData){
 "use server";
 const db=await createClient();const {data}=await db.auth.getUser();if(!data.user)redirect("/login");
 const next=normalizeReplies(data.user.user_metadata.arstar_saved_replies).filter(x=>x.id!==form.get("id"));
 const {error}=await db.auth.updateUser({data:{arstar_saved_replies:next}});
 redirect("/dashboard/settings/replies?status="+(error?"failed":"removed"));
}
export default async function SavedRepliesPage({searchParams}:{searchParams:Promise<{status?:string}>}){
 const db=await createClient();const {data}=await db.auth.getUser();if(!data.user)redirect("/login");
 const replies=normalizeReplies(data.user.user_metadata.arstar_saved_replies),params=await searchParams;
 const status:Record<string,string>={saved:"Template saved.",removed:"Template removed.",invalid:"Check the title and reply length.",limit:"You can save up to 20 templates.",failed:"Unable to update templates."};
 return <main className="ar-workspace-directory"><header className="ar-directory-heading"><h1>Saved replies</h1><Link href="/dashboard/settings?view=customers">Settings</Link></header><p className="text-xs">Personal reusable reply drafts. Do not include customer information or private details. Nothing is sent automatically.</p>
 {params.status&&Object.hasOwn(status,params.status)&&<p role="status">{status[params.status]}</p>}
 <section className="ar-settings-content my-2"><h2>Your templates ({replies.length}/20)</h2>{replies.map(r=><details key={r.id}><summary>{r.title}</summary><form action={saveReply} className="grid gap-2 my-2"><input type="hidden" name="id" value={r.id}/><label className="text-xs">Title<input className="block w-full rounded border p-2" name="title" required maxLength={80} defaultValue={r.title}/></label><label className="text-xs">Reply<textarea className="block w-full rounded border p-2" name="body" required maxLength={500} rows={3} defaultValue={r.body}/></label><button className="justify-self-start rounded border px-2 py-1 text-xs">Save</button></form><form action={removeReply}><input type="hidden" name="id" value={r.id}/><button className="text-xs underline">Remove template</button></form></details>)}
 {replies.length<20&&<details open={replies.length===0}><summary>Add reply</summary><form action={saveReply} className="grid gap-2 my-2"><label className="text-xs">Title<input className="block w-full rounded border p-2" name="title" required maxLength={80}/></label><label className="text-xs">Reply<textarea className="block w-full rounded border p-2" name="body" required maxLength={500} rows={3}/></label><button className="justify-self-start rounded bg-[#0F52BA] text-white px-3 py-1 text-xs">Add template</button></form></details>}</section>
 <section className="ar-settings-content"><h2>Starter templates</h2>{DEFAULT_REPLIES.map(r=><details key={r.id}><summary>{r.title}</summary><p>{r.body}</p></details>)}</section><Link href="/dashboard/community">Back to Community</Link></main>;
}
