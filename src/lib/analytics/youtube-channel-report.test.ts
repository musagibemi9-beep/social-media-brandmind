import {describe,it,expect,vi} from "vitest";
vi.mock("server-only",()=>({}));
import {youtubeReportDateRange,normalizeYouTubeAnalyticsRows,YOUTUBE_ANALYTICS_SCOPE} from "./youtube-channel-report";

describe("YouTube report: date and schema contracts",()=>{
  it("requests completed days rather than a partially reported current day",()=>{
    expect(youtubeReportDateRange(new Date("2026-11-20T15:00:00Z"))).toEqual({
      startDate:"2026-10-23",endDate:"2026-11-19",
    });
  });
  it("parses the provider column names instead of assuming their order",()=>{
    const result=normalizeYouTubeAnalyticsRows({
      columnHeaders:[{name:"views"},{name:"day"},{name:"subscribersLost"},{name:"estimatedMinutesWatched"},{name:"subscribersGained"}],
      rows:[[120,"2026-11-19",1,240.5,3]],
    });
    expect(result).toEqual([{day:"2026-11-19",views:120,estimatedMinutesWatched:240.5,subscribersGained:3,subscribersLost:1}]);
  });
  it("does not invent daily analytics rows when Google returns no rows",()=>{
    expect(normalizeYouTubeAnalyticsRows({columnHeaders:[
      {name:"day"},{name:"views"},{name:"estimatedMinutesWatched"},{name:"subscribersGained"},{name:"subscribersLost"}
    ],rows:[]})).toEqual([]);
  });
  it("rejects incorrect Google response columns",()=>{
    expect(()=>normalizeYouTubeAnalyticsRows({columnHeaders:[{name:"day"},{name:"views"}],rows:[]})).toThrow("unexpected analytics columns");
  });
  it("declares the exact authorized analytics permission",()=>{
    expect(YOUTUBE_ANALYTICS_SCOPE).toBe("https://www.googleapis.com/auth/yt-analytics.readonly");
  });
});
