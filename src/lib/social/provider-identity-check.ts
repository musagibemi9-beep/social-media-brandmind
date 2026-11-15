export type AccountIdentityResult = {
  verified:boolean;
  providerId:string|null;
  name:string|null;
  username:string|null;
  message:string;
};
type AccountIdentityInput={platform:string;providerAccountId:string;connectionMethod?:string|null;accessToken?:string|null};
type Options={fetchImpl?:typeof fetch;graphVersion?:string};

export async function inspectProviderAccountIdentity(input:AccountIdentityInput, options:Options={}):Promise<AccountIdentityResult>{
  const get=options.fetchImpl??fetch;
  const fail=(message:string):AccountIdentityResult=>({
    verified:false,providerId:null,name:null,username:null,message,
  });
  const platform=input.platform.toLowerCase();
  const token=input.accessToken;
  let url:string;
  const headers:Record<string,string>={};
  if(platform==="facebook"||platform==="instagram"){
    if(!token)return fail("No valid stored provider token is available; this check does not reconnect accounts.");
    const direct=platform==="instagram"&&input.connectionMethod==="instagram_login";
    const graph=direct?"graph.instagram.com":"graph.facebook.com";
    const id=direct?"me":encodeURIComponent(input.providerAccountId);
    url="https://"+graph+"/"+(options.graphVersion??"v24.0")+"/"+id+
      "?fields="+encodeURIComponent(platform==="facebook"?"id,name":"id,name,username");
    headers.Authorization="Bearer "+token;
  }else if(platform==="bluesky"){
    url="https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor="+encodeURIComponent(input.providerAccountId);
  }else if(platform==="linkedin"){
    if(!token)return fail("LinkedIn provider identity cannot be checked without a valid session.");
    url="https://api.linkedin.com/v2/userinfo";
    headers.Authorization="Bearer "+token;
  }else if(platform==="youtube"){
    if(!token)return fail("YouTube channel authorization is not available. Reconnect the channel.");
    url="https://www.googleapis.com/youtube/v3/channels?part=id,snippet&mine=true";
    headers.Authorization="Bearer "+token;
  }else if(platform==="x"){
    if(!token)return fail("X provider identity cannot be checked without an authorized token.");
    url="https://api.x.com/2/users/me";
    headers.Authorization="Bearer "+token;
  }else return fail("Read-only identity verification is not implemented for this provider.");

  try{
    const response=await get(url,{method:"GET",redirect:"manual",cache:"no-store",
      signal:AbortSignal.timeout(8500),headers});
    const data=await response.json().catch(()=>null) as unknown;
    if(!response.ok||!data||typeof data!=="object"||Array.isArray(data))
      return fail("Provider identity could not be verified. Account permissions may have changed.");
    const body=data as Record<string,unknown>;
    const profile:Record<string,unknown>=platform==="youtube"
      ?(Array.isArray(body.items) && body.items[0] && typeof body.items[0]==="object"
          ? { ...(body.items[0] as Record<string,unknown>),
              name: (body.items[0] as {snippet?:{title?:string}}).snippet?.title ?? null } : {})
      :platform==="x"&&body.data&&typeof body.data==="object"
      ?body.data as Record<string,unknown>:body;
    const id=platform==="linkedin"?profile.sub:platform==="bluesky"?profile.did:profile.id;
    const name=typeof profile.name==="string"?profile.name:
      typeof profile.displayName==="string"?profile.displayName:null;
    const username=typeof profile.username==="string"?profile.username:
      typeof profile.handle==="string"?profile.handle:null;
    if(typeof id!=="string"||id!==input.providerAccountId){
      return fail("The provider returned a different account ID. Disconnect and reconnect only after checking the correct destination.");
    }
    return {verified:true,providerId:id,name,username,
      message:"Provider confirmed this exact account ID. Check that its displayed name and username match the intended Page or profile."};
  }catch{return fail("The provider identity lookup could not be completed. No account was modified.");}
}
