"use client";
import Link from "next/link";
import DriveFilePicker,{type DrivePickerConfig} from "./drive-file-picker";
import DropboxFilePicker,{type DropboxPickerConfig} from "./dropbox-file-picker";
import OneDriveFilePicker,{type OneDriveConfig} from "./onedrive-file-picker";
import {CLOUD_PROVIDERS} from "@/lib/integrations/cloud-providers";
export default function CloudFilePicker({driveConfig,dropboxConfig,oneDriveConfig,brandId,types,maxBytes,onFile,disabled=false,className}:{driveConfig?:DrivePickerConfig|null;dropboxConfig?:DropboxPickerConfig|null;oneDriveConfig?:OneDriveConfig|null;brandId:string;types:readonly string[];maxBytes:number;onFile:(file:File)=>void|Promise<void>;disabled?:boolean;className?:string}){
 return <details className="min-w-0 rounded-md border border-current/10 p-2"><summary className="cursor-pointer text-sm font-semibold">Import from cloud</summary><div className="mt-2 space-y-2">
 {driveConfig&&<DriveFilePicker key={"drive-"+brandId} config={driveConfig} types={types} maxBytes={maxBytes} onFile={onFile} disabled={disabled} className={className}/>}
 {dropboxConfig&&<DropboxFilePicker key={"dropbox-"+brandId} config={dropboxConfig} types={types} maxBytes={maxBytes} onFile={onFile} disabled={disabled} className={className}/>}
 {oneDriveConfig&&<OneDriveFilePicker key={"onedrive-"+brandId} config={oneDriveConfig} types={types} maxBytes={maxBytes} onFile={onFile} disabled={disabled} className={className}/>}
 {CLOUD_PROVIDERS.filter(p=>!(p.key==="drive"&&driveConfig)&&!(p.key==="dropbox"&&dropboxConfig)&&!(p.key==="onedrive"&&oneDriveConfig)).map(p=><div key={p.key} className="flex flex-wrap items-center justify-between gap-2 text-xs"><span>{p.name}</span><a href={p.url} target="_blank" rel="noopener noreferrer" className="underline">Open provider</a><small className="basis-full opacity-80">Manual transfer available</small></div>)}
 <p className="text-xs">Direct selection is an optional connection feature. Manual upload stays free.</p><Link className="text-xs underline" href={"/dashboard/integrations?brandId="+encodeURIComponent(brandId)}>Connection settings</Link>
 </div></details>;
}
