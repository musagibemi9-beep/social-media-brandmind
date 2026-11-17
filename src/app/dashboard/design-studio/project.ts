import {blank,validateDesign,type Design} from "./model";
export type FontAsset={family:string;label:string;data:string};
export type Project={version:2;id:string;name:string;pages:Design[];fonts:FontAsset[]};
export const MAX_PAGES=12,MAX_PROJECT_BYTES=28_000_000,CLOUD_BYTES=4_000_000;
const safeId=(value:unknown)=>typeof value==="string"&&/^[a-zA-Z0-9-]{1,80}$/.test(value)?value:crypto.randomUUID();
export function fontAsset(raw:unknown):FontAsset{
 if(!raw||typeof raw!=="object")throw Error("Invalid font asset.");
 const f=raw as FontAsset;
 if(typeof f.family!=="string"||!/^BMFont-[a-f0-9]{12}$/.test(f.family)||typeof f.label!=="string"||typeof f.data!=="string"||f.data.length>2_800_000||!/^data:font\/(?:woff2?|ttf|otf);base64,[A-Za-z0-9+/=]+$/.test(f.data))throw Error("Invalid embedded font.");
 const bytes=atob(f.data.split(",")[1].slice(0,12));const head=bytes.slice(0,4);
 if(!["wOFF","wOF2","OTTO","\u0000\u0001\u0000\u0000"].includes(head))throw Error("Unsupported font signature.");
 return {family:f.family,label:f.label.slice(0,100),data:f.data};
}
export function projectSize(raw:unknown){return new TextEncoder().encode(JSON.stringify(raw)).byteLength}
export function makeProject(first=blank()):Project{return {version:2,id:crypto.randomUUID(),name:first.name,pages:[first],fonts:[]}}
export function validateProject(raw:unknown):Project{
 if(!raw||typeof raw!=="object")throw Error("Invalid project.");
 const p=raw as Omit<Partial<Project>,"version">&{version?:number};
 if(p.version===1){const d=validateDesign(raw);d.id=safeId((raw as Design).id);return {version:2,id:d.id,name:d.name,pages:[d],fonts:[]}}
 if(p.version!==2||!Array.isArray(p.pages)||p.pages.length<1||p.pages.length>MAX_PAGES)throw Error("Project must have 1–12 pages.");
 if(projectSize(p)>MAX_PROJECT_BYTES)throw Error("Project exceeds the 28 MB local project limit.");
 const assets=Array.isArray(p.fonts)?p.fonts.slice(0,5).map(fontAsset):[];const unique=assets.filter((f,i)=>assets.findIndex(a=>a.family===f.family)===i);
 const ids=new Set<string>();const pages=p.pages.map(rawPage=>{const d=validateDesign(rawPage,unique.map(f=>f.family));const id=safeId(rawPage.id);d.id=ids.has(id)?crypto.randomUUID():id;ids.add(d.id);return d});
 return {version:2,id:safeId(p.id),name:typeof p.name==="string"?p.name.slice(0,100):pages[0].name,pages,fonts:unique};
}
export function clonePage(d:Design):Design{
 const groups=new Map<string,string>();return {...d,id:crypto.randomUUID(),name:(d.name+" copy").slice(0,100),layers:d.layers.map(l=>{if(l.groupId&&!groups.has(l.groupId))groups.set(l.groupId,crypto.randomUUID());return {...l,id:crypto.randomUUID(),groupId:groups.get(l.groupId)??""}})};
}
export function replacePage(pages:Design[],index:number,d:Design){return pages.map((p,i)=>i===index?d:p)}
export function fontCSS(assets:FontAsset[]){return assets.map(f=>{const a=fontAsset(f);return '@font-face{font-family:"'+a.family+'";src:url("'+a.data+'");font-weight:normal;font-style:normal}'}).join("\n")}
