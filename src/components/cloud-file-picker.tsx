"use client";
import Link from "next/link";
import LinkMediaPicker from "./link-media-picker";
import MediaLibraryPicker from "./media-library-picker";
import type {LibraryAsset} from "@/lib/media/library-assets";
import DriveFilePicker,{type DrivePickerConfig} from "./drive-file-picker";
import DropboxFilePicker,{type DropboxPickerConfig} from "./dropbox-file-picker";
import OneDriveFilePicker,{type OneDriveConfig} from "./onedrive-file-picker";
import {CLOUD_PROVIDERS} from "@/lib/integrations/cloud-providers";
export default function CloudFilePicker({driveConfig,dropboxConfig,oneDriveConfig,brandId,types,maxBytes,onFile,onAsset,onLocal,linkUrl,allowLink=false,disabled=false,className}:{driveConfig?:DrivePickerConfig|null;dropboxConfig?:DropboxPickerConfig|null;oneDriveConfig?:OneDriveConfig|null;brandId:string;types:readonly string[];maxBytes:number;onFile:(file:File)=>void|Promise<void>;onAsset?:(asset:LibraryAsset)=>void;onLocal?:()=>void;linkUrl?:string;allowLink?:boolean;disabled?:boolean;className?:string}){
 return <details className="min-w-0 rounded-md border border-current/10 p-2"><summary className="cursor-pointer text-sm font-semibold">Upload media</summary><div className="mt-2 space-y-2">
 {onLocal&&<button type="button" className={className??"rounded-md border px-3 py-2 text-sm font-semibold"} disabled={disabled} onClick={onLocal}>From device · Free</button>}
 {brandId&&<MediaLibraryPicker key={"library-"+brandId} brandId={brandId} types={types} maxBytes={maxBytes} onFile={onFile} onAsset={onAsset} disabled={disabled}/>}
 <p className="text-xs font-semibold">From cloud</p>
 {driveConfig&&<DriveFilePicker key={"drive-"+brandId} config={driveConfig} types={types} maxBytes={maxBytes} onFile={onFile} disabled={disabled} className={className}/>}
 {dropboxConfig&&<DropboxFilePicker key={"dropbox-"+brandId} config={dropboxConfig} types={types} maxBytes={maxBytes} onFile={onFile} disabled={disabled} className={className}/>}
 {oneDriveConfig&&<OneDriveFilePicker key={"onedrive-"+brandId} config={oneDriveConfig} types={types} maxBytes={maxBytes} onFile={onFile} disabled={disabled} className={className}/>}
 {CLOUD_PROVIDERS.filter(p=>!(p.key==="drive"&&driveConfig)&&!(p.key==="dropbox"&&dropboxConfig)&&!(p.key==="onedrive"&&oneDriveConfig)).map(p=><div key={p.key} className="flex flex-wrap items-center justify-between gap-2 text-xs"><span>{p.name}</span><a href={p.url} target="_blank" rel="noopener noreferrer" className="underline">Open provider</a><small className="basis-full opacity-80">Manual transfer available</small></div>)}
 {allowLink&&<LinkMediaPicker key={"link-"+brandId} brandId={brandId} suggestedUrl={linkUrl} onFile={onFile} disabled={disabled}/>}
 <p className="text-xs">Four complimentary direct imports are planned across cloud providers; additional use requires an extension once metering and billing are enabled. Manual upload stays free.</p><Link className="text-xs underline" href={"/dashboard/integrations?brandId="+encodeURIComponent(brandId)}>Connection settings</Link>
 </div></details>;
}
