import {createClient} from "@/lib/supabase/client";
import {validateProject,projectSize,CLOUD_BYTES,type Project} from "./project";
export type CloudRow={id:string;name:string;updated_at:string;revision:number};
export async function listCloud(owner:string,brandId:string):Promise<CloudRow[]>{
 const c=createClient();const {data,error}=await c.from("design_studio_projects").select("id,name,updated_at,revision").eq("owner_id",owner).eq("brand_id",brandId).order("updated_at",{ascending:false}).limit(50);if(error)throw Error("Cloud list unavailable: "+error.message);return data??[];
}
export async function readCloud(owner:string,brandId:string,id:string){const c=createClient();const {data,error}=await c.from("design_studio_projects").select("document,revision").eq("owner_id",owner).eq("brand_id",brandId).eq("id",id).single();if(error)throw Error(error.message);const p=validateProject(data.document);p.id=id;return{project:p,revision:Number(data.revision)}}
export async function writeCloud(owner:string,brandId:string,p:Project,revision:number|null){
 if(projectSize(p)>CLOUD_BYTES)throw Error("Cloud copy exceeds 4 MB. Save locally or reduce image/font size.");
 const c=createClient(),row={id:p.id,owner_id:owner,brand_id:brandId,name:p.name,document:p};
 if(revision===null){const {data,error}=await c.from("design_studio_projects").insert(row).select("revision").single();if(error)throw Error(error.code==="23505"?"A cloud copy already exists. Open the cloud copy before updating, or save a new copy.":error.message);return Number(data.revision)}
 const {data,error}=await c.from("design_studio_projects").update({name:p.name,document:p,revision:revision+1,updated_at:new Date().toISOString()}).eq("owner_id",owner).eq("brand_id",brandId).eq("id",p.id).eq("revision",revision).select("revision").maybeSingle();if(error)throw Error(error.message);if(!data)throw Error("Cloud copy changed. Open the latest version or save a separate copy.");return Number(data.revision);
}
export async function deleteCloud(owner:string,brandId:string,id:string){const c=createClient();const {error}=await c.from("design_studio_projects").delete().eq("owner_id",owner).eq("brand_id",brandId).eq("id",id);if(error)throw Error(error.message)}
