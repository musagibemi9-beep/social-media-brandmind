/** Only real saved post attachments, never decorative stock artwork. */
export default function PostCardMedia({media}:{media:unknown}){
 const files=Array.isArray(media)?media.filter((value):value is string=>typeof value==="string"&&/^https?:\/\//i.test(value)):[];
 if(!files.length)return null;
 const first=files[0];const video=/\.(mp4|mov|webm)(?:[?#]|$)/i.test(first);
 return <div className="ar-post-card-media">{video?<div className="ar-video-label" aria-label="Video attachment">Video</div>:<img src={first} alt="Post attachment" loading="lazy" decoding="async" referrerPolicy="no-referrer"/>}{files.length>1&&<span className="ar-post-media-count">+{files.length-1}</span>}</div>;
}
