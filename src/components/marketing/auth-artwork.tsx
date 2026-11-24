'use client'
import { useState } from 'react'
export default function AuthArtwork({src,alt}:{src:string;alt:string}){
 const [failed,setFailed]=useState(false)
 return <img src={src} alt={alt} width={1000} height={750} className="arstar-auth-artwork" hidden={failed} onError={()=>setFailed(true)} decoding="async"/>
}
