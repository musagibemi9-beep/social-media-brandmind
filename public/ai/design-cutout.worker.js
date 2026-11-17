/* Optional local AI cutout. Model card and upstream: Apache-2.0.
 * Public model files: onnx-community/ormbg-ONNX, revision pinned.
 * No external inference endpoint. Input is a local image data URL.
 */
import {pipeline,env,RawImage} from "https://esm.sh/@huggingface/transformers@3.8.1";
env.allowLocalModels=false;env.useBrowserCache=true;env.backends.onnx.wasm.numThreads=2;
self.onmessage=async e=>{const src=e.data?.src;if(typeof src!=="string"||src.length>8000000||!/^data:image\/(png|jpeg|webp);base64,/.test(src))return;
 try{
 self.postMessage({type:"progress",message:"Loading local cutout model. First use downloads model files."});
 const options={revision:"33d7cc32d4a8c7a9f9e7654bfc775cf015ae61de",dtype:"fp32",device:"wasm",progress_callback:p=>{if(p?.status)self.postMessage({type:"progress",message:"Model: "+p.status})}};
 const segment=await pipeline("background-removal","onnx-community/ormbg-ONNX",options);
 const image=await RawImage.read(src);const output=await segment(image);const result=Array.isArray(output)?output[0]:output;
 if(!result||typeof result.toBlob!=="function")throw Error("Unsupported cutout model output.");
 const blob=await result.toBlob("image/png");if(blob.size>6000000)throw Error("Cutout exceeds the local image limit.");
 self.postMessage({type:"result",blob});
 }catch(err){self.postMessage({type:"error",message:err instanceof Error?err.message:"Local cutout failed."})}
};