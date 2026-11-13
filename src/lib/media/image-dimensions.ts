// Bounded, dependency-free structural image inspection for publishing checks.
// Reads only the first <= 8 KiB. It does not decode pixels, crop, resize or
// pretend that a valid header proves the entire remote image is intact.
export type ImageDimensions = { width: number; height: number };
export type InstagramImageAssessment =
  | { valid: true; message: string }
  | { valid: false; code: "INSTAGRAM_ASPECT_RATIO_UNSUPPORTED" | "INSTAGRAM_DIMENSIONS_INVALID"; message: string };

function valid(width: number, height: number): ImageDimensions | null {
  return Number.isSafeInteger(width) && Number.isSafeInteger(height) &&
    width > 0 && height > 0 && width <= 65535 && height <= 65535
    ? { width, height } : null;
}

export function readImageDimensions(
  bytes: Uint8Array,
  kind: "jpeg" | "png" | "webp",
): ImageDimensions | null {
  const u16be = (i: number) => (bytes[i] << 8) | bytes[i + 1];
  const u32be = (i: number) =>
    ((bytes[i] * 0x1000000) + (bytes[i+1] << 16) + (bytes[i+2] << 8) + bytes[i+3]) >>> 0;
  if (kind === "png") {
    if (bytes.length < 24 ||
      ![137,80,78,71,13,10,26,10].every((x,i)=>bytes[i]===x) ||
      bytes[12]!==73 || bytes[13]!==72 || bytes[14]!==68 || bytes[15]!==82) return null;
    return valid(u32be(16),u32be(20));
  }
  if (kind === "jpeg") {
    if (bytes.length < 4 || bytes[0]!==0xff || bytes[1]!==0xd8) return null;
    let p=2;
    while (p + 3 < bytes.length) {
      if (bytes[p]!==0xff) return null;
      while (p<bytes.length && bytes[p]===0xff)p++;
      const marker=bytes[p++];
      if (marker===0xd9 || marker===0xda || marker===undefined)break;
      if (marker===0x01||(marker>=0xd0&&marker<=0xd7))continue;
      if (p+2>bytes.length)break;
      const length=u16be(p);
      if (length<2||p+length>bytes.length)break;
      const sof=(marker>=0xc0&&marker<=0xcf&&![0xc4,0xc8,0xcc].includes(marker));
      if (sof && length>=7) return valid(u16be(p+5),u16be(p+3));
      p+=length;
    }
    return null;
  }
  // WebP RIFF container: VP8X (extended), VP8L (lossless), VP8 (lossy).
  if(bytes.length<30 || String.fromCharCode(...bytes.slice(0,4))!=="RIFF" ||
    String.fromCharCode(...bytes.slice(8,12))!=="WEBP")return null;
  const chunk=String.fromCharCode(...bytes.slice(12,16));
  if(chunk==="VP8X" && bytes.length>=30){
    const w=1+bytes[24]+(bytes[25]<<8)+(bytes[26]<<16);
    const h=1+bytes[27]+(bytes[28]<<8)+(bytes[29]<<16);
    return valid(w,h);
  }
  if(chunk==="VP8L" && bytes.length>=25 && bytes[20]===0x2f){
    const w=1+bytes[21]+((bytes[22]&0x3f)<<8);
    const h=1+(bytes[22]>>6)+(bytes[23]<<2)+((bytes[24]&0x0f)<<10);
    return valid(w,h);
  }
  if(chunk==="VP8 " && bytes.length>=30 && bytes[23]===0x9d &&
    bytes[24]===0x01&&bytes[25]===0x2a){
    return valid((bytes[26]|(bytes[27]<<8))&0x3fff,(bytes[28]|(bytes[29]<<8))&0x3fff);
  }
  return null;
}

// Conservative Instagram feed API gate. The API currently specifies JPEG
// images with aspect ratios from 4:5 to 1.91:1. Pixels are not modified here.
export function assessInstagramImage(dim: ImageDimensions): InstagramImageAssessment {
  if (dim.width < 2 || dim.height < 2) return {
    valid: false,code:"INSTAGRAM_DIMENSIONS_INVALID",
    message:"Image is too small to publish reliably. Upload a proper JPEG image."
  };
  const ratio=dim.width/dim.height;
  if (ratio < 0.8 - 0.00001 || ratio > 1.91 + 0.00001) return {
    valid:false,code:"INSTAGRAM_ASPECT_RATIO_UNSUPPORTED",
    message:`Image is ${dim.width}×${dim.height} (aspect ${ratio.toFixed(2)}). Instagram feed publishing supports 4:5 to 1.91:1; export a correctly sized JPEG. BrandMind will not silently crop your image.`
  };
  return {valid:true,message:`Image dimensions verified: ${dim.width}×${dim.height} (aspect ${ratio.toFixed(2)}).`};
}
