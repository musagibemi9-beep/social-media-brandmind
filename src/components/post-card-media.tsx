"use client";
import {useState} from "react";
import AppIcon from "@/components/app-icon";
/** Real saved attachments only, with an explicit fallback for expired URLs. */
function Attachment({src}:{src:string}){
 const [failed,setFailed]=useState(false);
 if(failed)return <div className="ar-post-media-fallback" role="img" aria-label="Attachment preview unavailable"><AppIcon name="palette" size={18}/></div>;
 return <img src={src} alt="Post attachment" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={()=>setFailed(true)}/>;
}
export default function PostCardMedia({media}:{media:unknown}){
 const files=Array.isArray(media)?media.filter((value):value is string=>typeof value==="string"&&(value.toLowerCase().startsWith("https://")||value.toLowerCase().startsWith("http://"))):[];
 if(!files.length)return null;
 const first=files[0];const video=/\.(mp4|mov|webm)(?:[?#]|$)/i.test(first);
 return <div className="ar-post-card-media">{video?<div className="ar-video-label" aria-label="Video attachment">Video</div>:<Attachment key={first} src={first}/>}{files.length>1&&<span className="ar-post-media-count">+{files.length-1}</span>}</div>;
}
