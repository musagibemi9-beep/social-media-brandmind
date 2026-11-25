import {safeEmail} from "./website-inquiry";
export function buildEmailDraft(to:string,subject:string,body:string){
 if(!safeEmail(to)||!subject.trim()||subject.length>200||body.length>8000)throw Error("Invalid draft");
 const parts:string[]=[];let chunk="";
 for(const c of subject.replace(/[\r\n\u0000]/g," ")){if(Buffer.byteLength(chunk+c,"utf8")>42){parts.push(chunk);chunk=""}chunk+=c;}
 if(chunk)parts.push(chunk);
 const header=parts.map(p=>"=?UTF-8?B?"+Buffer.from(p).toString("base64")+"?=").join("\r\n ");
 const encoded=Buffer.from(body.replace(/\r?\n/g,"\r\n"),"utf8").toString("base64").match(/.{1,76}/g)?.join("\r\n")??"";
 return ["X-Unsent: 1","To: "+to,"Subject: "+header,"MIME-Version: 1.0","Content-Type: text/plain; charset=UTF-8","Content-Transfer-Encoding: base64","",encoded,""].join("\r\n");
}
