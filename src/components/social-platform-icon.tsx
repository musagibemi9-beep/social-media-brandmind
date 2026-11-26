import type { SVGProps } from "react";

type Platform = "facebook" | "instagram" | "linkedin" | "tiktok" | "x" | "pinterest" | "youtube" | "bluesky" | "threads" | "reddit" | "snapchat" | string;

export default function SocialPlatformIcon({ platform, size = 20, className = "" }: { platform: Platform; size?: number; className?: string }) {
  const common: SVGProps<SVGSVGElement> = { width: size, height: size, viewBox: "0 0 24 24", className, "aria-hidden": true, focusable: false };
  switch (platform) {
    case "facebook":
      return <svg {...common} viewBox="0 0 24 24"><path fill="currentColor" d="M13.6 21v-8h2.7l.4-3.1h-3.1v-2c0-.9.3-1.6 1.6-1.6h1.7V3.5c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.4v2.1H7.4V13h2.8v8z"/></svg>;
    case "instagram":
      return <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.9"><rect x="3.1" y="3.1" width="17.8" height="17.8" rx="5.2"/><circle cx="12" cy="12" r="4.1"/><circle cx="17.8" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>;
    case "linkedin":
      return <svg {...common} fill="currentColor"><path d="M5.2 8.4a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM3.5 10h3.4v10.5H3.5zM9 10h3.3v1.4h.1a3.7 3.7 0 0 1 3.3-1.8c3.5 0 4.2 2.3 4.2 5.2v5.7h-3.4v-5.1c0-1.2 0-2.8-1.7-2.8s-2 1.3-2 2.7v5.2H9z"/></svg>;
    case "tiktok":
      return <svg {...common} fill="currentColor"><path d="M19.7 8.2a7.4 7.4 0 0 1-4.4-1.5v7.1a5.7 5.7 0 1 1-5-5.7v3.6a2.2 2.2 0 1 0 1.5 2.1V2.8h3.5c.2 2.3 1.8 4 4.4 4.3z"/></svg>;
    case "x":
      return <svg {...common} fill="currentColor"><path d="M18.9 2.8h3.1l-6.8 7.8 8 10.6H17l-5.1-6.7-5.8 6.7H3l7.3-8.4L2.6 2.8H10l4.6 6.1zm-1.1 16.5h1.7L8.1 4.6H6.3z"/></svg>;
    case "pinterest":
      return <svg {...common} fill="currentColor"><path d="M12 2a10 10 0 0 0-3.6 19.3c0-.8 0-1.8.2-2.7l1.3-5.5s-.3-.6-.3-1.5c0-1.4.8-2.5 1.9-2.5.9 0 1.3.7 1.3 1.5 0 .9-.6 2.2-.9 3.4-.3 1 .5 1.8 1.5 1.8 1.8 0 3-2.3 3-5 0-2.1-1.4-3.7-4-3.7-2.9 0-4.7 2.2-4.7 4.6 0 .8.2 1.4.6 1.9.2.2.2.3.1.6l-.2.8c-.1.3-.3.4-.6.3-1.3-.5-1.9-1.9-1.9-3.5 0-2.6 2.2-5.8 6.7-5.8 3.6 0 6 2.6 6 5.4 0 3.7-2 6.5-5 6.5-1 0-2-.6-2.3-1.2l-.7 2.7c-.2 1-.8 1.9-1.2 2.7A10 10 0 1 0 12 2"/></svg>;
    case "youtube":
      return <svg {...common}><rect x="2.2" y="5" width="19.6" height="14" rx="4" fill="currentColor"/><path d="m10 9 5.2 3-5.2 3z" fill="#fff"/></svg>;
    case "threads":
      return <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M18.2 9.3c-.5-3.7-2.7-5.8-6.3-5.8-4.4 0-7 3.2-7 8.5s2.7 8.5 7.1 8.5c3.7 0 6-2 6-5.1 0-2.7-1.8-4.2-4.8-4.2-2.1 0-3.5 1.1-3.5 2.8 0 1.4 1 2.3 2.4 2.3 2.2 0 3.7-2.3 3.4-5.1-.2-2.2-1.4-3.4-3.4-3.4"/></svg>;
    case "google_business":
      return <svg {...common}><path fill="#4285F4" d="M4 9h16v12H4z"/><path fill="#fff" d="M8 14h4v7H8z"/><path fill="#1A73E8" d="M3 3h18l2 6H1z"/><path fill="#8AB4F8" d="M7 3h5v6H5zm10 0h4l2 6h-6z"/><path fill="#fff" d="M19 14a3 3 0 1 0 0 4v-2h-2v-1h3v4a4.5 4.5 0 1 1-.2-6z"/></svg>;
    case "whatsapp_business":
      return <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 19l1.3-4A9 9 0 1 1 9 20.1L4 21z"/><path d="M9 7c-1-1-3 1-2 3 1 3 3 5 6 6 2 1 4-1 3-2l-2-1-1 1c-2-1-3-2-4-4l1-1z"/></svg>;
    case "reddit":
      return <svg {...common} fill="currentColor"><path d="M21.5 12.4a2.3 2.3 0 0 0-3.9-1.6 9.2 9.2 0 0 0-4.5-1.4l.8-3.7 2.6.6a1.7 1.7 0 1 0 .2-1.2l-3.3-.8a.6.6 0 0 0-.7.5l-1 4.6a9.3 9.3 0 0 0-4.7 1.4 2.3 2.3 0 1 0-2.7 3.7 4.5 4.5 0 0 0-.1.9c0 3.2 3.5 5.8 7.8 5.8s7.8-2.6 7.8-5.8l-.1-.9a2.3 2.3 0 0 0 1.8-2.1ZM9 15.2a1.2 1.2 0 1 1 0-2.4 1.2 1.2 0 0 1 0 2.4Zm6.2 2.7a5.2 5.2 0 0 1-6.4 0 .5.5 0 0 1 .7-.7 4.1 4.1 0 0 0 5 0 .5.5 0 1 1 .7.7Zm-.2-2.7a1.2 1.2 0 1 1 0-2.4 1.2 1.2 0 0 1 0 2.4Z"/></svg>;
    case "bluesky":
      return <svg {...common} fill="currentColor"><path d="M5.2 3.4C7.8 5.3 10.6 9.2 12 11.3c1.4-2.1 4.2-6 6.8-7.9 1.9-1.4 5-2.5 5 1 0 .7-.4 5.8-.7 6.6-.9 2.8-4.1 3.5-7 3 5 .8 6.3 3.4 3.5 6-5.3 4.7-7.6-1.2-8.2-3.1-.1-.4-.2-.6-.4-.6s-.3.2-.4.6c-.6 1.9-2.9 7.8-8.2 3.1-2.8-2.6-1.5-5.2 3.5-6-2.9.5-6.1-.2-7-3C-1.4 10.2-1.8 5.1-1.8 4.4c0-3.5 3.1-2.4 5-1Z" transform="translate(1 0) scale(.92)"/></svg>;
    default:
      return <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="8.5"/><path d="M3.8 12h16.4M12 3.5c2.3 2.4 3.3 5.2 3.3 8.5s-1 6.1-3.3 8.5c-2.3-2.4-3.3-5.2-3.3-8.5s1-6.1 3.3-8.5Z"/></svg>;
  }
}
