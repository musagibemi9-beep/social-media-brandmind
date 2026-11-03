import {describe,expect,it} from "vitest";
import {generateRecurrencePreview as preview} from "./recurrence-preview";
const base={startDate:"2026-11-03",endDate:"2026-11-10",localTime:"10:30",timeZone:"Africa/Kampala"};
describe("recurrence preview (never queues or publishes)",()=>{
  it("produces daily UTC times from Kampala local wall time",()=>{
    const p=preview({...base,rule:{frequency:"daily"}});
    expect(p.occurrences).toHaveLength(8);
    expect(p.occurrences[0]).toEqual({localDate:"2026-11-03",scheduledAt:"2026-11-03T07:30:00.000Z"});
  });
  it("selects exact weekdays with stable ordering",()=>{
    const p=preview({...base,rule:{frequency:"weekly",weekdays:[2,4]}});
    expect(p.occurrences.map(x=>x.localDate)).toEqual(["2026-11-03","2026-11-05","2026-11-10"]);
  });
  it("never silently shifts a missing 31st to the next month",()=>{
    const p=preview({startDate:"2026-11-01",endDate:"2027-02-02",localTime:"09:00",
      timeZone:"Africa/Kampala",rule:{frequency:"monthly",dayOfMonth:31}});
    expect(p.occurrences.map(x=>x.localDate)).toEqual(["2026-12-31","2027-01-31"]);
  });
  it("skips spring-forward wall times that never happen",()=>{
    const p=preview({startDate:"2027-03-13",endDate:"2027-03-15",localTime:"02:30",
      timeZone:"America/New_York",rule:{frequency:"daily"}});
    expect(p.skippedNonexistentLocalTimes).toEqual(["2027-03-14"]);
    expect(p.occurrences).toHaveLength(2);
  });
  it("selects earliest occurrence of a repeated fall-back hour",()=>{
    const p=preview({startDate:"2027-11-07",endDate:"2027-11-07",localTime:"01:30",
      timeZone:"America/New_York",rule:{frequency:"daily"}});
    expect(p.occurrences[0].scheduledAt).toBe("2027-11-07T05:30:00.000Z");
  });
  it("does not create more than the permitted batch size",()=>{
    const p=preview({...base,rule:{frequency:"daily"},maxOccurrences:3});
    expect(p.occurrences).toHaveLength(3);
    expect(p.truncated).toBe(true);
  });
  it("refuses impossible calendar dates, malformed time and invalid zones",()=>{
    expect(()=>preview({...base,startDate:"2027-02-30",rule:{frequency:"daily"}})).toThrow();
    expect(()=>preview({...base,localTime:"25:00",rule:{frequency:"daily"}})).toThrow();
    expect(()=>preview({...base,timeZone:"Other/Nowhere",rule:{frequency:"daily"}})).toThrow();
    expect(()=>preview({...base,rule:{frequency:"weekly",weekdays:[]}})).toThrow();
  });
  it("rejects expansion past one year",()=>{
    expect(()=>preview({...base,endDate:"2028-01-01",rule:{frequency:"daily"}})).toThrow();
  });
});
