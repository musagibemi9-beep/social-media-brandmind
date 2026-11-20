/** Disabled-by-default, uncertified social video adapter contracts. */
export type VideoPilot="facebook"|"threads"|"linkedin"|"tiktok";
export const VIDEO_FLAGS:Record<VideoPilot,string>={facebook:"FACEBOOK_VIDEO_PUBLISHING_ENABLED",threads:"THREADS_VIDEO_PUBLISHING_ENABLED",linkedin:"LINKEDIN_VIDEO_PUBLISHING_ENABLED",tiktok:"TIKTOK_VIDEO_PUBLISHING_ENABLED"};
export const PILOT_VIDEO_MAX=64*1024*1024;
export function enabledVideoPilot(platform:VideoPilot,env:Record<string,string|undefined>=process.env){return env[VIDEO_FLAGS[platform]]==="true"}
export function isMp4Video(raw:string){try{const u=new URL(raw);return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&/\.mp4$/i.test(u.pathname)}catch{return false}}
export function validateVideoPilot(platform:VideoPilot,media:readonly string[],allowed=enabledVideoPilot(platform)):
{valid:true}|{valid:false;code:string;message:string}{
 if(media.length!==1||!isMp4Video(media[0]))return{valid:false,code:platform.toUpperCase()+"_SINGLE_MP4_REQUIRED",message:"Select exactly one MP4. Mixed images and videos cannot be published together."};
 if(!allowed)return{valid:false,code:platform.toUpperCase()+"_VIDEO_NOT_CERTIFIED",message:"Video publishing has not been certified for "+platform+"."};
 return{valid:true};
}
export function facebookVideoParams(token:string,url:string,description:string,title:string){
 return new URLSearchParams({access_token:token,file_url:url,description,title:title.slice(0,100),published:"true"});
}
export function threadsVideoParams(url:string,caption:string,title:string){
 return new URLSearchParams({media_type:"VIDEO",video_url:url,text:caption,alt_text:title.slice(0,1000)});
}
export function linkedInVideoPost(author:string,caption:string,videoUrn:string,title:string){
 return{author,commentary:caption,visibility:"PUBLIC",distribution:{feedDistribution:"MAIN_FEED",targetEntities:[],thirdPartyDistributionChannels:[]},lifecycleState:"PUBLISHED",isReshareDisabledByAuthor:false,content:{media:{title:title.slice(0,100),id:videoUrn}}};
}
