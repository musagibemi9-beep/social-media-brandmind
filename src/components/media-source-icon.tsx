import AppIcon from "./app-icon";
/** Local vector marks for supported providers; generic functional icons for editor actions. */
export default function MediaSourceIcon({name,size=24}:{name:string;size?:number}){
 const props={width:size,height:size,viewBox:"0 0 24 24","aria-hidden":true as const,focusable:false as const};
 if(name==="drive")return <svg {...props}><path fill="#0F9D58" d="M8 2h8L4 22l-4-7z"/><path fill="#F4B400" d="M8 2h8l8 13h-8z"/><path fill="#4285F4" d="M4 22h16l4-7H8z"/></svg>;
 if(name==="dropbox")return <svg {...props} fill="#0061FF"><path d="m6 1 6 4-6 4-6-4zm12 0 6 4-6 4-6-4zM6 9l6 4-6 4-6-4zm12 0 6 4-6 4-6-4zM6 18l6-4 6 4-6 4z"/></svg>;
 if(name==="onedrive")return <svg {...props}><path fill="#0364B8" d="M9.5 5a6 6 0 0 1 10.7 4 4.9 4.9 0 0 1-1 9.7H5a4.7 4.7 0 0 1-.3-9.4A5.5 5.5 0 0 1 9.5 5Z"/><path fill="#1490DF" d="M4.7 9.3a6 6 0 0 1 8.4 3.1L20 17.8H5a4.3 4.3 0 0 1-.3-8.5Z"/><path fill="#28A8EA" d="M10 14.6l8-5.2a4.7 4.7 0 0 1 1.2 9.3H5z"/></svg>;
 if(name==="device")return <svg {...props} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5"/></svg>;
 if(name==="library"||name==="images")return <svg {...props} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m3 17 5-5 4 4 4-6 5 7"/></svg>;
 if(name==="link")return <svg {...props} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="m10 14 4-4M8 16l-1 1a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0m2 10a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-1 1" transform="translate(1 0) scale(.9)"/></svg>;
 return <AppIcon name={name} size={size}/>;
}
