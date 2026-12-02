import { describe, expect, it, vi } from "vitest";
import { inspectMediaForPlatform, isTrustedMediaStorageUrl, sniffMediaSignature } from "./media-readiness";

const origin = "https://project.supabase.co";
const base = origin + "/storage/v1/object/public/brandmind-media/brand/u/";
const jpeg = [0xff,0xd8,0xff,0xe0,0x00,0x10,0x4a,0x46,0x49,0x46];
const png = [137,80,78,71,13,10,26,10,0,0];
function responder(bytes: number[], options: {
  total?: number; status?: number; contentType?: string; range?: string | null;
} = {}) {
  const status = options.status ?? 206;
  const headers: Record<string,string> = {
    "content-type": options.contentType ?? "image/jpeg",
  };
  if (options.range !== null) headers["content-range"] =
    options.range ?? ("bytes 0-9/" + (options.total ?? 256));
  return vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
    new Response(new Blob([Uint8Array.from(bytes)]), { status, headers }));
}

describe("bounded server-side media readiness", () => {
  it("identifies image magic bytes independently of filename", () => {
    expect(sniffMediaSignature(Uint8Array.from(jpeg))).toBe("jpeg");
    expect(sniffMediaSignature(Uint8Array.from(png))).toBe("png");
    expect(sniffMediaSignature(Uint8Array.from([71,73,70,56,57,97]))).toBe("gif");
    expect(sniffMediaSignature(Uint8Array.from([82,73,70,70,0,0,0,0,87,69,66,80]))).toBe("webp");
    expect(sniffMediaSignature(Uint8Array.from([0,0,0,20,102,116,121,112,105,115,111,109]))).toBe("mp4");
    expect(sniffMediaSignature(Uint8Array.from([0,0,0,0]))).toBe("unknown");
  });
  it("refuses SSRF targets and only trusts first-party public storage", () => {
    expect(isTrustedMediaStorageUrl(base+"a.jpg",origin)).toBe(true);
    for (const url of [
      "http://project.supabase.co/storage/v1/object/public/brandmind-media/a.jpg",
      "https://project.supabase.co.evil.test/storage/v1/object/public/brandmind-media/a.jpg",
      "https://project.supabase.co:444/storage/v1/object/public/brandmind-media/a.jpg",
      "https://user:pass@project.supabase.co/storage/v1/object/public/brandmind-media/a.jpg",
      "https://project.supabase.co/storage/v1/object/sign/brandmind-media/a.jpg",
      "https://127.0.0.1/internal",
    ]) expect(isTrustedMediaStorageUrl(url,origin)).toBe(false);
  });
  it("probes only trusted hosted bytes, with redirects disabled and range bounded", async () => {
    const mock = responder(jpeg);
    const report=await inspectMediaForPlatform(
      {platform:"linkedin",mediaUrls:[base+"image.png"]},
      {storageOrigin:origin,fetchImpl:mock as unknown as typeof fetch},
    );
    expect(report.status).toBe("ready");
    expect(report.items[0]).toMatchObject({kind:"jpeg",byteLength:256});
    expect(mock).toHaveBeenCalledOnce();
    expect(mock.mock.calls[0][1]).toMatchObject({
      method:"GET",redirect:"manual",headers:{Range:"bytes=0-8191"},
    });
  });
  it("never fetches arbitrary external host URLs", async () => {
    const mock=responder(jpeg);
    const report=await inspectMediaForPlatform(
      {platform:"facebook",mediaUrls:["https://evil.example/image.jpg"]},
      {storageOrigin:origin,fetchImpl:mock as unknown as typeof fetch},
    );
    expect(report.status).toBe("unverified");
    expect(report.items[0].code).toBe("EXTERNAL_MEDIA_UNVERIFIED");
    expect(mock).not.toHaveBeenCalled();
  });
  it("rejects missing media, a redirected object and invalid file signatures", async () => {
    const missing=await inspectMediaForPlatform(
      {platform:"facebook",mediaUrls:[base+"missing.jpg"]},
      {storageOrigin:origin,fetchImpl:responder([], {status:404}) as unknown as typeof fetch},
    );
    expect(missing.items[0].code).toBe("MEDIA_UNAVAILABLE");
    const redirect=await inspectMediaForPlatform(
      {platform:"facebook",mediaUrls:[base+"redirect.jpg"]},
      {storageOrigin:origin,fetchImpl:responder([], {status:302}) as unknown as typeof fetch},
    );
    expect(redirect.items[0].code).toBe("MEDIA_REDIRECT");
    const invalid=await inspectMediaForPlatform(
      {platform:"facebook",mediaUrls:[base+"bad.jpg"]},
      {storageOrigin:origin,fetchImpl:responder([60,104,116,109,108,62],{contentType:"text/html"}) as unknown as typeof fetch},
    );
    expect(invalid.items[0].code).toBe("MEDIA_BYTES_UNRECOGNIZED");
  });
  it("detects real PNG bytes even under an Instagram .jpg filename", async () => {
    const report=await inspectMediaForPlatform(
      {platform:"instagram",mediaUrls:[base+"fake.jpg"]},
      {storageOrigin:origin,fetchImpl:responder(png,{contentType:"image/png"}) as unknown as typeof fetch},
    );
    expect(report).toMatchObject({status:"blocked",blocked:1});
    expect(report.items[0].code).toBe("MEDIA_FORMAT_UNSUPPORTED");
  });
  it("checks adapter limits using total content range, not the 64-byte sample", async () => {
    const report=await inspectMediaForPlatform(
      {platform:"bluesky",mediaUrls:[base+"big.jpg"]},
      {storageOrigin:origin,fetchImpl:responder(jpeg,{total:2*1024*1024+1}) as unknown as typeof fetch},
    );
    expect(report.items[0]).toMatchObject({status:"blocked",code:"MEDIA_TOO_LARGE"});
  });
  it("will not claim ready if storage does not disclose total size", async () => {
    const report=await inspectMediaForPlatform(
      {platform:"x",mediaUrls:[base+"unknown.jpg"]},
      {storageOrigin:origin,fetchImpl:responder(jpeg,{range:null}) as unknown as typeof fetch},
    );
    expect(report.items[0]).toMatchObject({status:"unverified",code:"MEDIA_SIZE_UNVERIFIED"});
  });
  it("checks Instagram feed aspect ratio from actual JPEG image dimensions", async () => {
    const portrait=[0xff,0xd8,0xff,0xe0,0,4,0,0,0xff,0xc0,0,11,8,7,128,4,56,1,1,0,2,0];
    const result=await inspectMediaForPlatform(
      {platform:"instagram",mediaUrls:[base+"portrait.jpg"]},
      {storageOrigin:origin,fetchImpl:responder(portrait,{contentType:"image/jpeg"}) as unknown as typeof fetch},
    );
    expect(result).toMatchObject({status:"blocked",blocked:1});
    expect(result.items[0]).toMatchObject({code:"INSTAGRAM_ASPECT_RATIO_UNSUPPORTED",width:1080,height:1920});
  });
  it("keeps unknown JPEG dimensions unverified rather than inventing readiness", async () => {
    const result=await inspectMediaForPlatform(
      {platform:"instagram",mediaUrls:[base+"no-size.jpg"]},
      {storageOrigin:origin,fetchImpl:responder(jpeg,{contentType:"image/jpeg"}) as unknown as typeof fetch},
    );
    expect(result.items[0].code).toBe("INSTAGRAM_DIMENSIONS_UNVERIFIED");
    expect(result.items[0].status).toBe("unverified");
  });
  it("accepts a valid 4:5 Instagram JPEG and reports verified dimensions", async () => {
    const correct=[0xff,0xd8,0xff,0xe0,0,4,0,0,0xff,0xc0,0,11,8,5,70,4,56,1,1,0,2,0];
    const result=await inspectMediaForPlatform(
      {platform:"instagram",mediaUrls:[base+"valid.jpg"]},
      {storageOrigin:origin,fetchImpl:responder(correct,{contentType:"image/jpeg"}) as unknown as typeof fetch},
    );
    expect(result).toMatchObject({status:"ready",ready:1});
    expect(result.items[0]).toMatchObject({width:1080,height:1350});
  });
  it("blocks wrong reported MIME even when file header looks valid", async () => {
    const report=await inspectMediaForPlatform(
      {platform:"facebook",mediaUrls:[base+"mismatch.jpg"]},
      {storageOrigin:origin,fetchImpl:responder(jpeg,{contentType:"text/html"}) as unknown as typeof fetch},
    );
    expect(report.items[0]).toMatchObject({status:"blocked",code:"MEDIA_MIME_MISMATCH"});
  });
  it("blocks ephemeral Adobe short URLs before dispatching external publishes", async () => {
    const mock=responder(jpeg);
    const report=await inspectMediaForPlatform(
      {
        platform:"instagram",
        mediaUrls:[
          "https://photoshop-api.adobe.io/v2/short-url/urn:aaid:ps:US:1b910d96-704f-4ea1-9f13-29403c810000",
          "https://at.adobe.com/k1tPt1oIbRdwKxmB",
        ],
      },
      {storageOrigin:origin,fetchImpl:mock as unknown as typeof fetch},
    );
    expect(report).toMatchObject({status:"blocked",blocked:2});
    expect(report.items.every((item)=>item.code==="EPHEMERAL_MEDIA_URL_BLOCKED")).toBe(true);
    expect(mock).not.toHaveBeenCalled();
  });
});
