"use client";
import Link from "next/link";
import AdobeExpressPicker,{type AdobeExpressConfig} from "./adobe-express-picker";
import CanvaFilePicker from "./canva-file-picker";
import LinkMediaPicker from "./link-media-picker";
import MediaLibraryPicker from "./media-library-picker";
import MediaSourceIcon from "./media-source-icon";
import type {LibraryAsset} from "@/lib/media/library-assets";
import DriveFilePicker,{type DrivePickerConfig} from "./drive-file-picker";
import DropboxFilePicker,{type DropboxPickerConfig} from "./dropbox-file-picker";
import OneDriveFilePicker,{type OneDriveConfig} from "./onedrive-file-picker";
export default function CloudFilePicker({adobeConfig,canvaAvailable=false,driveConfig,dropboxConfig,oneDriveConfig,brandId,types,maxBytes,onFile,onAsset,onLocal,linkUrl,allowLink=false,disabled=false,className,initialProvider,autoOpenDrive=false} :{adobeConfig?:AdobeExpressConfig|null;canvaAvailable?:boolean;driveConfig?:DrivePickerConfig|null;dropboxConfig?:DropboxPickerConfig|null;oneDriveConfig?:OneDriveConfig|null;brandId:string;types:readonly string[];maxBytes:number;onFile:(file:File)=>void|Promise<void>;onAsset?:(asset:LibraryAsset)=>void;onLocal?:()=>void;linkUrl?:string;allowLink?:boolean;disabled?:boolean;className?:string;initialProvider?:string;autoOpenDrive?:boolean}){
 return <details className="ar-media-source-menu min-w-0" open={initialProvider?true:undefined}><summary><MediaSourceIcon name="images" size={18}/> Media</summary><div className="ar-media-source-grid" style={{alignItems:"start"}}>
 {onLocal&&<button type="button" className="ar-media-provider-button" disabled={disabled} onClick={onLocal} title="Upload from device" aria-label="Upload from device"><MediaSourceIcon name="device" size={22}/><span>Device</span></button>}
 {driveConfig?<DriveFilePicker key={"drive-"+brandId} brandId={brandId} autoOpen={autoOpenDrive} config={driveConfig} types={types} maxBytes={maxBytes} onFile={onFile} disabled={disabled} className={className}/>:<button type="button" className="ar-media-provider-button" disabled title="Drive connection not configured"><MediaSourceIcon name="drive"/><span>Drive</span></button>}
 {dropboxConfig?<DropboxFilePicker key={"dropbox-"+brandId} config={dropboxConfig} types={types} maxBytes={maxBytes} onFile={onFile} disabled={disabled} className={className}/>:<button type="button" className="ar-media-provider-button" disabled title="Dropbox connection not configured"><MediaSourceIcon name="dropbox"/><span>Dropbox</span></button>}
 {oneDriveConfig?<OneDriveFilePicker key={"onedrive-"+brandId} brandId={brandId} config={oneDriveConfig} types={types} maxBytes={maxBytes} onFile={onFile} disabled={disabled} className={className}/>:<button type="button" className="ar-media-provider-button" disabled title="OneDrive connection not configured"><MediaSourceIcon name="onedrive"/><span>OneDrive</span></button>}
 {canvaAvailable&&types.includes("image/png")&&<CanvaFilePicker key={"canva-"+brandId} brandId={brandId} maxBytes={maxBytes} onFile={onFile} disabled={disabled} autoOpen={initialProvider==="canva"}/>}
 {adobeConfig&&types.includes("image/png")&&<AdobeExpressPicker key={"adobe-"+brandId} config={adobeConfig} maxBytes={maxBytes} disabled={disabled} onFile={onFile}/>}
 </div>
 {(!driveConfig||!dropboxConfig||!oneDriveConfig)&&<p className="ar-media-note">Dimmed providers require configuration.</p>}
 {brandId&&<MediaLibraryPicker key={"library-"+brandId} brandId={brandId} types={types} maxBytes={maxBytes} onFile={onFile} onAsset={onAsset} disabled={disabled}/>}
 {allowLink&&<LinkMediaPicker key={"link-"+brandId} brandId={brandId} suggestedUrl={linkUrl} onFile={onFile} disabled={disabled}/>}
 <Link className="ar-media-settings" title="Connection settings" aria-label="Connection settings" href={"/dashboard/integrations?brandId="+encodeURIComponent(brandId)}>Connections</Link>
 </details>;
}
