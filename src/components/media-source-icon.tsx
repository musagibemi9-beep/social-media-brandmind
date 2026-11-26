import AppIcon from "./app-icon";
/** Local vector marks for supported providers; generic functional icons for editor actions. */
export default function MediaSourceIcon({name,size=24}:{name:string;size?:number}){
 const props={width:size,height:size,viewBox:"0 0 24 24","aria-hidden":true as const,focusable:false as const};
 if(name==="drive")return <svg {...props}><path fill="#0F9D58" d="M8 2h8L4 22l-4-7z"/><path fill="#F4B400" d="M8 2h8l8 13h-8z"/><path fill="#4285F4" d="M4 22h16l4-7H8z"/></svg>;
 if(name==="dropbox")return <svg {...props} fill="#0061FF"><path d="m6 1 6 4-6 4-6-4zm12 0 6 4-6 4-6-4zM6 9l6 4-6 4-6-4zm12 0 6 4-6 4-6-4zM6 18l6-4 6 4-6 4z"/></svg>;
 if(name==="onedrive")return <svg {...props}><path fill="#0364B8" d="M9.5 5a6 6 0 0 1 10.7 4 4.9 4.9 0 0 1-1 9.7H5a4.7 4.7 0 0 1-.3-9.4A5.5 5.5 0 0 1 9.5 5Z"/><path fill="#1490DF" d="M4.7 9.3a6 6 0 0 1 8.4 3.1L20 17.8H5a4.3 4.3 0 0 1-.3-8.5Z"/><path fill="#28A8EA" d="M10 14.6l8-5.2a4.7 4.7 0 0 1 1.2 9.3H5z"/></svg>;
 if(name==="sharepoint")return <svg {...props}><circle cx="14" cy="7" r="6" fill="#036C70"/><circle cx="18" cy="14" r="5.5" fill="#1A9BA1"/><circle cx="12" cy="18" r="5" fill="#37C6D0"/><rect x="1" y="6" width="12" height="12" rx="2" fill="#03787C"/><path d="M10 9H6.8a1.6 1.6 0 0 0 0 3.2h1.8a1.6 1.6 0 0 1 0 3.2H5" fill="none" stroke="white" strokeWidth="1.6"/></svg>;
 if(name==="box")return <svg {...props}><path d="M2 5v10m0-2.5a3.2 3.2 0 1 1 0 5m9-2.5a3.2 3.2 0 1 1 6.4 0 3.2 3.2 0 0 1-6.4 0m8-3 5 6m0-6-5 6" fill="none" stroke="#0061D5" strokeWidth="2.2" strokeLinecap="round"/></svg>;
 if(name==="icloud")return <svg {...props}><path fill="#67C9FF" d="M6 18a5 5 0 0 1-.5-10A6.5 6.5 0 0 1 18 8.1 5 5 0 0 1 19 18Z"/><path fill="#259CF0" d="M11 18a6 6 0 0 1 7-9.9 5 5 0 0 1 1 9.9z"/></svg>;
 if(name==="canva")return <svg {...props}><circle cx="12" cy="12" r="11" fill="#00BFC5"/><path fill="#7953E8" d="M23 12A11 11 0 0 1 5 20L19 4a11 11 0 0 1 4 8Z"/><path d="M16 6c-5-3-10 2-10 7 0 4 3 6 7 3 2-1 3-3 3-4" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round"/></svg>;
 if(name==="adobe")return <svg {...props}><rect x="1" y="1" width="22" height="22" rx="5" fill="#16172B"/><path d="m5 18 6.3-13h2.2L20 18h-5l-3-7-3.4 7z" fill="#FF5677"/><path d="m12 5 8 13h-4.8l-3.5-8z" fill="#F8BA4B"/><path d="m5 18 4.6-9 2.1 4.6L9 18Z" fill="#8E65FF"/></svg>;
 if(name==="device")return <svg {...props} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5"/></svg>;
 if(name==="library"||name==="images")return <svg {...props} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m3 17 5-5 4 4 4-6 5 7"/></svg>;
 if(name==="link")return <svg {...props} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="m10 14 4-4M8 16l-1 1a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0m2 10a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-1 1" transform="translate(1 0) scale(.9)"/></svg>;
 return <AppIcon name={name} size={size}/>;
}
