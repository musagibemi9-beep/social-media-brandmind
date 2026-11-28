export function safeLocalNext(value: string | null | undefined, fallback="/dashboard"): string {
 if(!value || !value.startsWith("/")||value.startsWith("//")||value.includes("\\")||/[\u0000-\u001f]/.test(value))return fallback;
 try{
  const u=new URL(value,"https://brandmind.invalid");
  if(u.origin!=="https://brandmind.invalid")return fallback;
  return u.pathname+u.search+u.hash;
 }catch{return fallback;}
}
export function trustedAuthOrigin(host:string|null|undefined,protocol:string|null|undefined):string|null {
 if(!host)return null;
 const target=host.toLowerCase().trim();
 if((target==="localhost:3000"||target==="127.0.0.1:3000")&&protocol==="http")return "http://"+target;
 if(protocol!=="https"||target.includes("/")||target.includes("@")||target.includes(":"))return null;
 if(target==="arstarcom.vercel.app"||target==="social-media-brandmind.vercel.app"||
    /^social-media-brandmind(?:-[a-z0-9-]+)?-financial-os3\.vercel\.app$/.test(target))
  return "https://"+target;
 return null;
}
