"use client";
import {useState} from "react";
import Link from "next/link";
import SocialPlatformIcon from "@/components/social-platform-icon";
const channels=[["facebook","Facebook"],["instagram","Instagram"],["linkedin","LinkedIn"],["bluesky","Bluesky"]];
export function ChannelMark({id,name}:{id:string;name:string}){return <span title={name} aria-label={name} className={"bm-social-mark bm-social-"+id}><SocialPlatformIcon platform={id} size={22}/></span>}
export function SocialStrip(){return <div className="bm-social-strip"><p>Connect your channels</p><div className="bm-social-strip-icons">{channels.map(([id,name])=><ChannelMark key={id} id={id} name={name}/>)}<Link href="/integrations" className="bm-social-more" aria-label="See additional integrations">+5</Link></div><Link href="/integrations" className="bm-social-strip-link">More integrations &amp; availability ↗</Link></div>}
export function Creator({guide=false}:{guide?:boolean}){
 return <svg className={"bm-creator-svg"+(guide?" bm-guide-character":"")} viewBox="0 0 210 192" role="img" aria-label={guide?"BrandMind animated guide":"Animated creator working on social posts"}>
 <ellipse cx="102" cy="177" rx="83" ry="8" fill="#07152d" opacity=".24"/>
 <g className="bm-worker-body">
 <path d="M52 154v-34c0-21 22-34 40-34h23c24 0 42 14 42 34v34" fill="#4769ed"/>
 <path d="M88 79v16q15 14 31 0V79" fill="#ba7956"/>
 <g className="bm-worker-head">
 <ellipse cx="75" cy="61" rx="6" ry="9" fill="#c58d64"/><ellipse cx="135" cy="61" rx="6" ry="9" fill="#c58d64"/>
 <ellipse cx="105" cy="53" rx="31" ry="37" fill="#dca57e"/>
 <path d="M76 55C61 26 78 8 104 8c24 0 39 13 32 37l-10-15c-12 7-29 11-45 3l-3 22z" fill="#162b49"/>
 <path d="M88 48l5 2m19 0 6-2" stroke="#b57a58" strokeWidth="1.6" strokeLinecap="round"/>
 <path d="M101 64q4 3 8 0" stroke="#b57959" strokeWidth="1.6" strokeLinecap="round" fill="none"/>
 <g className="bm-face-worried" stroke="#263247" strokeWidth="2.5" fill="none" strokeLinecap="round"><path d="m85 45 9 4m19 0 9-4M96 78q9-8 18 0"/><g className="bm-worker-eyes"><path d="M91 54v3m25-3v3"/></g><path className="bm-stress-mark" d="M62 25l-7-9m93 12 8-8" stroke="#ffc17d"/></g>
 <g className="bm-face-happy" stroke="#25364c" strokeWidth="2.5" fill="none" strokeLinecap="round"><path d="M85 54q5-6 10 0m18 0q5-6 10 0M96 70q9 12 18 0"/></g>
 </g>
 <path d="M52 122q-12 16 0 30" fill="none" stroke="#6382f5" strokeWidth="12" strokeLinecap="round"/>
 <g className="bm-worker-arm-left"><path d="M53 139q12 12 33 5" fill="none" stroke="#dca57e" strokeWidth="10" strokeLinecap="round"/><ellipse cx="87" cy="144" rx="9" ry="5" fill="#e1ad8b"/></g>
 <g className="bm-worker-arm-right"><path d="M152 122q9 17-6 23l-23 0" fill="none" stroke="#6382f5" strokeWidth="12" strokeLinecap="round"/><path d="M146 145l-22 1" stroke="#dca57e" strokeWidth="10" strokeLinecap="round"/><ellipse cx="121" cy="146" rx="8" ry="5" fill="#dfa982"/></g>
 <g className="bm-worker-point" fill="none" strokeLinecap="round"><path d="M153 124q15-6 19-26" stroke="#6382f5" strokeWidth="12"/><path d="M172 100l11-15" stroke="#dca57e" strokeWidth="9"/><path d="M183 85l-2-15" stroke="#dca57e" strokeWidth="5"/></g>
 </g>
 <rect x="18" y="160" width="174" height="8" rx="4" fill="#93afd2"/>
 <g className="bm-worker-laptop"><rect x="62" y="128" width="88" height="32" rx="5" fill="#d7e7fc"/><path d="M56 160h100l-5 5H61z" fill="#a7bddb"/><circle cx="106" cy="144" r="4.5" fill="#6a90c9"/></g>
 <g className="bm-worker-spark" fill="none" stroke="#71e4bd" strokeWidth="2.8" strokeLinecap="round"><path d="M156 36l5 5 10-14"/><path d="M173 46v8m-4-4h8"/></g>
 </svg>;
}
export function PostingDemo(){const [saved,setSaved]=useState(false);return <div className={"bm-post-demo"+(saved?" bm-demo-saved":"")}>
<div className="bm-demo-top"><i/><strong>Posting, simplified.</strong><small>Interactive demo</small></div>
<div className="bm-demo-stage"><div className="bm-demo-clock"><div className="bm-clock-face" aria-hidden="true"><i className="bm-clock-hour"/><i className="bm-clock-minute"/><b/></div><div><strong className="bm-before-label">Time slipping away</strong><strong className="bm-after-label">Time back for you</strong><small>Illustrative clock</small></div></div><Creator/><div className="bm-demo-queues"><div className="bm-demo-unified"><span>✓</span><strong>One approved post</strong><small>Selected channels</small></div>{channels.map(([id,name],index)=><div className="bm-demo-queue" key={id} style={{"--bm-queue-index":index} as React.CSSProperties}><ChannelMark id={id} name={name}/><div><strong>{name}</strong><small className="bm-before-label">Upload separately</small><small className="bm-after-label">Selected destination</small></div><span className="bm-before-label bm-demo-task">↻</span><span className="bm-upload-progress" aria-hidden="true"><i/></span><span className="bm-after-label bm-demo-check">✓</span></div>)}</div></div>
<div className="bm-demo-bottom"><div><strong className="bm-before-label">Four channels. Four repetitive tasks.</strong><strong className="bm-after-label">One post. Four selected channels.</strong><small>Example only — nothing is published.</small></div><button className="bm-demo-toggle" type="button" aria-pressed={saved} onClick={()=>setSaved(v=>!v)}>{saved?"Reset demo":"Try one-click demo →"}</button></div></div>}
const postDays=[0,2,4,7,9,11,14,16,18,21,23,25,27,29];
export function SchedulingDemo(){const [planned,setPlanned]=useState(false);return <div className={"bm-schedule-demo"+(planned?" bm-calendar-ready":"")}><div className="bm-demo-top"><i/><strong>Content calendar</strong><small>Sample month</small></div><div className="bm-schedule-head"><div><small>PLAN AHEAD</small><h3>One month in view</h3></div><span>{planned?"Sample plan ready":"Your next campaign"}</span></div><div className="bm-calendar-week" aria-hidden="true">{["M","T","W","T","F","S","S"].map((d,i)=><span key={i}>{d}</span>)}</div><div className="bm-calendar-days" aria-hidden="true">{Array.from({length:35},(_,i)=><span key={i} className={postDays.includes(i)?"bm-calendar-post":""} style={{animationDelay:(i*38)+"ms"}}>{i<30?i+1:""}{postDays.includes(i)?<i/>:null}</span>)}</div><div className="bm-schedule-footer"><div><strong>Approve content. Choose dates.</strong><small>Example, not a real schedule.</small></div><button type="button" aria-pressed={planned} className="bm-demo-toggle" onClick={()=>setPlanned(v=>!v)}>{planned?"Reset":"See a sample plan →"}</button></div></div>}
