import {describe, expect, it} from "vitest";
import {validateScheduleResubmission} from "./schedule-resubmission-guard";
const base={id:"old",social_account_id:"account-1"};
describe("schedule resubmission guard",()=>{
  it("allows a previously queued destination to move",()=>{
    expect(validateScheduleResubmission(["account-1"],[{...base,status:"queued"}])).toEqual({valid:true});
  });
  it.each(["published","publishing","failed","canceled","cancelled","uncertain"])("never reopens a %s destination",(status)=>{
    expect(validateScheduleResubmission(["account-1"],[{...base,status}]))
      .toMatchObject({valid:false,code:"TARGET_ALREADY_PROCESSED"});
  });
  it("allows an entirely new destination",()=>{
    expect(validateScheduleResubmission(["account-2"],[{...base,status:"published"}])).toEqual({valid:true});
  });
  it("rejects a mixed multi-destination request containing a completed target",()=>{
    expect(validateScheduleResubmission(["account-1","account-2"],[
      {...base,status:"queued"},
      {id:"completed",social_account_id:"account-2",status:"published"}
    ])).toMatchObject({valid:false,code:"TARGET_ALREADY_PROCESSED"});
  });
  it("rejects ambiguous duplicates",()=>{
    expect(validateScheduleResubmission(["account-1"],[
      {...base,status:"queued"},{id:"other",social_account_id:"account-1",status:"queued"}
    ])).toMatchObject({valid:false,code:"DUPLICATE_TARGET"});
  });
});
