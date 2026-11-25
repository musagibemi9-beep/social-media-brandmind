/** Shared registry for cloud services. Provider support is not a connection claim. */
export const CLOUD_PROVIDERS=[
 {key:"drive",name:"Google Drive",category:"Storage",url:"https://drive.google.com/",method:"Selected-file picker",formats:"Photos and supported videos"},
 {key:"dropbox",name:"Dropbox",category:"Storage",url:"https://www.dropbox.com/",method:"Selected-file chooser",formats:"Photos and supported videos"},
 {key:"onedrive",name:"OneDrive",category:"Storage",url:"https://onedrive.live.com/",method:"Read-only Microsoft Graph browser",formats:"Photos and supported videos"},
 {key:"sharepoint",name:"SharePoint",category:"Storage",url:"https://www.microsoft.com/microsoft-365/sharepoint/collaboration",method:"Microsoft File Picker",formats:"Team files"},
 {key:"box",name:"Box",category:"Storage",url:"https://www.box.com/",method:"Content Picker",formats:"Files and media"},
 {key:"icloud",name:"iCloud Drive",category:"Storage",url:"https://www.icloud.com/iclouddrive/",method:"Manual transfer pending supported integration",formats:"Files and media"},
 {key:"canva",name:"Canva",category:"Creative",url:"https://www.canva.com/",method:"Authorized design export",formats:"Design exports"},
 {key:"adobe",name:"Adobe Express",category:"Creative",url:"https://express.adobe.com/",method:"Authorized editor/export integration",formats:"Design exports"},
] as const;
export type CloudProviderKey=typeof CLOUD_PROVIDERS[number]["key"];
