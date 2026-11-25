export function validFollowupDate(value:string):boolean{
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<"2000-01-01"||value>"2100-12-31")return false;
 const ms=Date.parse(value+"T00:00:00Z");
 return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===value;
}
export function localDay(now=new Date()):string{
 const p=new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Kampala",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
 return ["year","month","day"].map(t=>p.find(x=>x.type===t)?.value??"").join("-");
}
