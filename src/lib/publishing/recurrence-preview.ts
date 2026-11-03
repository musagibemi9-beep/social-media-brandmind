/**
 * Deterministic, side-effect-free recurrence preview. Never writes content
 * targets and never calls a publishing provider.
 */
export type RecurrenceRule =
  | {frequency:"daily"}
  | {frequency:"weekly";weekdays:readonly number[]}
  | {frequency:"monthly";dayOfMonth:number};

export type RecurrenceInput={
  startDate:string; endDate:string; localTime:string; timeZone:string;
  rule:RecurrenceRule; maxOccurrences?:number;
};
export type RecurrenceOccurrence={localDate:string;scheduledAt:string};
export type RecurrencePreview={
  occurrences:RecurrenceOccurrence[];
  skippedNonexistentLocalTimes:string[];
  truncated:boolean;
};

const DATE=/^\d{4}-\d{2}-\d{2}$/;
const TIME=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
const DAY_MS=86400000;
function parseDay(value:string):number{
  if(!DATE.test(value))throw new Error("Use an ISO date (YYYY-MM-DD).");
  const ms=Date.parse(value+"T00:00:00Z");
  if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==value)
    throw new Error("The calendar date is invalid.");
  return ms;
}
function zoneFormatter(zone:string){
  try{
    return new Intl.DateTimeFormat("en-US",{
      timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit",
      hour:"2-digit",minute:"2-digit",hourCycle:"h23",
    });
  }catch{throw new Error("Choose a valid IANA time zone.");}
}
function parts(formatter:Intl.DateTimeFormat,utc:number){
  const values:Record<string,number>={};
  for(const part of formatter.formatToParts(new Date(utc))){
    if(["year","month","day","hour","minute"].includes(part.type))
      values[part.type]=Number(part.value);
  }
  return values;
}
function offsetMinutes(formatter:Intl.DateTimeFormat,utc:number):number{
  const p=parts(formatter,utc);
  const asUtc=Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute);
  return Math.round((asUtc-Math.floor(utc/60000)*60000)/60000);
}
/**
 * Resolves the exact local wall time. DST spring-forward gaps are skipped;
 * fall-back overlaps choose the earliest UTC instant, deterministically.
 */
function resolveWallTime(formatter:Intl.DateTimeFormat,dayMs:number,hour:number,minute:number):string|null{
  const anchor=dayMs+hour*3600000+minute*60000;
  const offsets=new Set<number>();
  for(const shift of [-DAY_MS,0,DAY_MS])
    offsets.add(offsetMinutes(formatter,anchor+shift));
  const candidates:number[]=[];
  const target=new Date(dayMs);
  for(const offset of offsets){
    const candidate=anchor-offset*60000;
    const p=parts(formatter,candidate);
    if(p.year===target.getUTCFullYear()&&p.month===target.getUTCMonth()+1&&
      p.day===target.getUTCDate()&&p.hour===hour&&p.minute===minute)
      candidates.push(candidate);
  }
  return candidates.length?new Date(Math.min(...candidates)).toISOString():null;
}
export function generateRecurrencePreview(input:RecurrenceInput):RecurrencePreview{
  const start=parseDay(input.startDate),end=parseDay(input.endDate);
  if(end<start)throw new Error("The end date must not precede the start date.");
  if((end-start)/DAY_MS>366)throw new Error("Preview windows are limited to 366 days.");
  if(!TIME.test(input.localTime))throw new Error("Choose a valid 24-hour local time.");
  const formatter=zoneFormatter(input.timeZone);
  const [hour,minute]=input.localTime.split(":").map(Number);
  const limit=input.maxOccurrences??366;
  if(!Number.isInteger(limit)||limit<1||limit>366)throw new Error("Occurrence limit must be 1–366.");
  if(input.rule.frequency==="weekly"&&(
    !input.rule.weekdays.length||
    input.rule.weekdays.some(day=>!Number.isInteger(day)||day<0||day>6)
  ))throw new Error("Select at least one valid weekday.");
  if(input.rule.frequency==="monthly"&&(
    !Number.isInteger(input.rule.dayOfMonth)||input.rule.dayOfMonth<1||input.rule.dayOfMonth>31
  ))throw new Error("Choose a day from 1–31.");
  const occurrences:RecurrenceOccurrence[]=[];
  const skippedNonexistentLocalTimes:string[]=[];
  let truncated=false;
  for(let ms=start;ms<=end;ms+=DAY_MS){
    const day=new Date(ms);
    const matches=input.rule.frequency==="daily"||
      (input.rule.frequency==="weekly"&&input.rule.weekdays.includes(day.getUTCDay()))||
      (input.rule.frequency==="monthly"&&input.rule.dayOfMonth===day.getUTCDate());
    if(!matches)continue;
    if(occurrences.length>=limit){truncated=true;break;}
    const localDate=day.toISOString().slice(0,10);
    const scheduledAt=resolveWallTime(formatter,ms,hour,minute);
    if(scheduledAt)occurrences.push({localDate,scheduledAt});
    else skippedNonexistentLocalTimes.push(localDate);
  }
  return {occurrences,skippedNonexistentLocalTimes,truncated};
}
