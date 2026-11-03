"use client";
import {useMemo,useState} from "react";
import {generateRecurrencePreview,type RecurrenceRule} from "@/lib/publishing/recurrence-preview";

type Props={onChooseDate:(localDateTime:string)=>void;brands:{id:string;name:string}[]};
function isoLocal(d:Date){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");}
const names=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
function toBrowserLocalInput(utcIso:string){
  // The composer uses datetime-local, so convert an absolute recurrence time
  // into the browser's local wall time without changing the instant.
  const date=new Date(utcIso);
  return isoLocal(date)+"T"+String(date.getHours()).padStart(2,"0")+":"+String(date.getMinutes()).padStart(2,"0");
}

export default function RecurringCalendarPlanner({onChooseDate,brands}:Props){
  const [brandId,setBrandId]=useState(brands[0]?.id??"");
  const [campaignName,setCampaignName]=useState("");
  const [templateCaption,setTemplateCaption]=useState("");
  const [saving,setSaving]=useState(false);
  const [saveMessage,setSaveMessage]=useState("");
  const [opened,setOpened]=useState(false);
  const [frequency,setFrequency]=useState<"daily"|"weekly"|"monthly">("weekly");
  const [weekdays,setWeekdays]=useState<number[]>([1,3,5]);
  const [dayOfMonth,setDayOfMonth]=useState(1);
  const [startDate,setStartDate]=useState(()=>isoLocal(new Date()));
  const [endDate,setEndDate]=useState(()=>{
    const d=new Date(); d.setDate(d.getDate()+30);return isoLocal(d);
  });
  const [localTime,setLocalTime]=useState("10:00");
  const [timeZone,setTimeZone]=useState(()=>Intl.DateTimeFormat().resolvedOptions().timeZone||"Africa/Kampala");
  const preview=useMemo(()=>{
    const rule:RecurrenceRule=frequency==="daily"?{frequency:"daily"}:
      frequency==="weekly"?{frequency:"weekly",weekdays}:{frequency:"monthly",dayOfMonth};
    try{
      return {value:generateRecurrencePreview({startDate,endDate,localTime,timeZone,rule,maxOccurrences:366}),error:""};
    }catch(e){return {value:null,error:e instanceof Error?e.message:"Invalid recurrence."};}
  },[startDate,endDate,localTime,timeZone,frequency,weekdays,dayOfMonth]);
  const available=preview.value?.occurrences.filter(x=>Date.parse(x.scheduledAt)>Date.now())??[];
  async function saveDraftPlan(){
    if(saving)return;
    setSaving(true);setSaveMessage("");
    try{
      const response=await fetch("/api/recurring-campaigns",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({brandId,name:campaignName,caption:templateCaption,frequency,
          weekdays,dayOfMonth,startDate,endDate,localTime,timeZone}),
      });
      const result=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(result.error??"Could not save draft plan.");
      setSaveMessage("Saved "+result.created+" draft occurrences. Nothing scheduled or published.");
    }catch(e){setSaveMessage(e instanceof Error?e.message:"Could not save plan.");}
    finally{setSaving(false);}
  }
  return <section className="mt-5 rounded-2xl border border-white/10 bg-white/[.035] p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-sm font-semibold text-white/90">Recurring schedule planner</h2>
        <p className="mt-1 text-xs leading-5 text-white/45">Preview up to a year of daily, weekly or monthly publishing dates without scheduling posts.</p></div>
      <button type="button" aria-expanded={opened} onClick={()=>setOpened(v=>!v)}
        className="rounded-xl border border-white/15 px-3 py-2 text-xs font-semibold text-white/80 hover:bg-white/10">
        {opened?"Close planner":"Plan recurring dates"}
      </button>
    </div>
    {opened&&<div className="mt-4 space-y-4 border-t border-white/10 pt-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-xs text-white/65">Brand
          <select value={brandId} onChange={e=>setBrandId(e.target.value)}
            className="block w-full rounded-lg border border-white/15 bg-[#161824] p-2 text-white">
            {brands.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-xs text-white/65">Campaign name
          <input value={campaignName} maxLength={140} onChange={e=>setCampaignName(e.target.value)}
            placeholder="e.g. Weekly education series"
            className="block w-full rounded-lg border border-white/15 bg-[#161824] p-2 text-white"/>
        </label>
      </div>
      <label className="block space-y-1 text-xs text-white/65">Draft caption template
        <textarea value={templateCaption} maxLength={10000} rows={2} onChange={e=>setTemplateCaption(e.target.value)}
          placeholder="Describe the recurring content. Review each occurrence before publication."
          className="block w-full rounded-lg border border-white/15 bg-[#161824] p-2 text-white"/>
      </label>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="space-y-1 text-xs text-white/65">Frequency
          <select value={frequency} onChange={e=>setFrequency(e.target.value as typeof frequency)}
            className="block w-full rounded-lg border border-white/15 bg-[#161824] p-2 text-white">
            <option value="daily">Every day</option><option value="weekly">Selected weekdays</option><option value="monthly">Day of month</option>
          </select>
        </label>
        <label className="space-y-1 text-xs text-white/65">Start date
          <input type="date" value={startDate} onChange={e=>setStartDate(e.target.value)}
            className="block w-full rounded-lg border border-white/15 bg-[#161824] p-2 text-white"/>
        </label>
        <label className="space-y-1 text-xs text-white/65">End date
          <input type="date" value={endDate} onChange={e=>setEndDate(e.target.value)}
            className="block w-full rounded-lg border border-white/15 bg-[#161824] p-2 text-white"/>
        </label>
        <label className="space-y-1 text-xs text-white/65">Local posting time
          <input type="time" value={localTime} onChange={e=>setLocalTime(e.target.value)}
            className="block w-full rounded-lg border border-white/15 bg-[#161824] p-2 text-white"/>
        </label>
      </div>
      <label className="block max-w-xs space-y-1 text-xs text-white/65">IANA timezone
        <input value={timeZone} onChange={e=>setTimeZone(e.target.value)}
          placeholder="Africa/Kampala"
          className="block w-full rounded-lg border border-white/15 bg-[#161824] p-2 text-white"/>
      </label>
      {frequency==="weekly"&&<fieldset className="flex flex-wrap gap-2">
        <legend className="mb-2 text-xs text-white/65">Publishing weekdays</legend>
        {names.map((name,day)=><label key={day} className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-2 text-xs text-white/70">
          <input type="checkbox" checked={weekdays.includes(day)} onChange={e=>setWeekdays(current=>e.target.checked?[...current,day].sort():current.filter(x=>x!==day))}/>{name}
        </label>)}
      </fieldset>}
      {frequency==="monthly"&&<label className="block max-w-[160px] space-y-1 text-xs text-white/65">Day of month (1–31)
        <input type="number" min={1} max={31} value={dayOfMonth} onChange={e=>setDayOfMonth(Number(e.target.value))}
          className="block w-full rounded-lg border border-white/15 bg-[#161824] p-2 text-white"/>
      </label>}
      {preview.error?<p role="alert" className="text-xs text-rose-200">{preview.error}</p>:
      <div>
        <p role="status" aria-live="polite" className="text-xs text-white/60">
          {available.length} future dates · {preview.value?.skippedNonexistentLocalTimes.length??0} invalid daylight-saving times skipped
          {preview.value?.truncated?" · Preview limit reached":""}
        </p>
        <div className="mt-3 grid max-h-64 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3 lg:grid-cols-6">
          {available.slice(0,60).map(date=><button key={date.scheduledAt} type="button"
            onClick={()=>onChooseDate(toBrowserLocalInput(date.scheduledAt))}
            className="rounded-lg border border-white/10 bg-white/[.035] p-2 text-left text-xs text-white/70 hover:border-violet-300/50 hover:text-white"
            title="Open the composer for this date">
            <span className="block font-semibold">{date.localDate}</span><span className="text-white/40">{localTime}</span>
          </button>)}
        </div>
        {available.length>60&&<p className="mt-2 text-[11px] text-white/40">Showing the next 60 dates out of {available.length}. Narrow the date range to inspect later dates.</p>}
      </div>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={()=>void saveDraftPlan()}
          disabled={saving||!brandId||!campaignName.trim()||!!preview.error||!available.length}
          className="rounded-xl border border-violet-300/30 bg-violet-300/10 px-4 py-2 text-xs font-semibold text-violet-100 disabled:opacity-40">
          {saving?"Saving…":"Save draft campaign"}
        </button>
        <a href="/dashboard/recurring-campaigns" className="text-xs text-cyan-200 underline">Manage saved campaigns</a>
      </div>
      {saveMessage&&<p role="status" className="text-xs text-white/75">{saveMessage}</p>}
      <p className="text-[11px] leading-5 text-amber-100/70">Draft-only persistence. Saved dates are not publishing targets. Selecting a date opens the composer; no social account is contacted automatically.</p>
    </div>}
  </section>;
}
