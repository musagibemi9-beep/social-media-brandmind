import {describe,it,expect} from "vitest";
import {getRecordedRetryBlock,UNCONFIRMED_PUBLISHING_MESSAGE} from "./uncertain-publish";
describe("recorded retry safety",()=>{
 it("blocks existing publication evidence",()=>{
  expect(getRecordedRetryBlock({providerPostId:"provider-post"})).not.toBeNull();
  expect(getRecordedRetryBlock({publishedAt:"2026-11-25T00:00:00Z"})).not.toBeNull();
 });
 it("blocks legacy ambiguous errors",()=>{
  for(const lastError of [UNCONFIRMED_PUBLISHING_MESSAGE,"Request timeout","Connection reset","ECONNRESET","Unknown outcome"])expect(getRecordedRetryBlock({lastError})).not.toBeNull();
 });
 it("allows confirmed rejections to proceed to existing checks",()=>{
  for(const lastError of ["Unauthorized 401","Invalid media","Manually verified absent from provider. Review before explicitly retrying."])expect(getRecordedRetryBlock({lastError})).toBeNull();
 });
});
