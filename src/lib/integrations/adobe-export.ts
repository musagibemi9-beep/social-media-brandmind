export function decodeAdobeImage(value:unknown,maxBytes:number):{bytes:Uint8Array<ArrayBuffer>;type:"image/png"|"image/jpeg";name:string}{
 if(!value||typeof value!=="object")throw Error("Adobe did not return an image.");
 const asset=value as {data?:unknown;dataType?:unknown;fileType?:unknown;fileName?:unknown};
 if(typeof asset.data!=="string"||asset.dataType!=="base64")throw Error("Unsupported Adobe export. Choose PNG.");
 if(!Number.isFinite(maxBytes)||maxBytes<=0||asset.data.length>Math.ceil(maxBytes/3)*4+100)throw Error("Adobe export exceeds the editor file size limit.");
 const match=/^data:(image\/png|image\/jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(asset.data);
 const type=match?.[1]??asset.fileType;
 const encoded=match?.[2]??asset.data;
 if((type!=="image/png"&&type!=="image/jpeg")||! /^[A-Za-z0-9+/]+={0,2}$/.test(encoded))throw Error("Adobe returned an unsupported image type.");
 const binary=atob(encoded);if(!binary.length||binary.length>maxBytes)throw Error("Adobe export exceeds the editor file size limit.");
 const bytes=Uint8Array.from(binary,ch=>ch.charCodeAt(0));
 const png=[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v);
 const jpg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
 if(type==="image/png"?!png:!jpg)throw Error("The Adobe export does not match its image format.");
 const stem=(typeof asset.fileName==="string"?asset.fileName:"Adobe Express design").replace(/\.(png|jpe?g)$/i,"").replace(/[^a-zA-Z0-9._ -]/g,"-").slice(0,110)||"Adobe Express design";
 return {bytes,type,name:stem+(type==="image/png"?".png":".jpg")};
}
