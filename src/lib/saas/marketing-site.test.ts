import {describe,expect,it} from "vitest";
import {readFileSync} from "node:fs";

const read=(path:string)=>readFileSync(new URL("../../../"+path,import.meta.url),"utf8");

describe("BrandMind public marketing entry point",()=>{
  it("animates the creator and connects the guide to real homepage sections",()=>{
    const home=read("src/app/page.tsx"), shell=read("src/components/marketing/site-shell.tsx");
    const guide=read("src/components/marketing/journey-guide.tsx"), css=read("src/app/brandmind-social-story.css");
    const demo=read("src/components/marketing/social-story.tsx");
    for(const id of ["bm-post-once","bm-create-ai","bm-plan-ahead","bm-many-brands"]){expect(home).toContain(`id="${id}"`);expect(guide).toContain(id);}
    expect(shell).toContain("<JourneyGuide/>");expect(shell).toContain('label:"Home"');
    expect(guide).toContain('addEventListener("scroll"');expect(guide).toContain("aria-expanded");
    expect(css).toContain("bmTypingLeft");expect(css).toContain("bmUpload");expect(css).toContain("bmGuidePoint");
    expect(demo).toContain("bm-worker-point");expect(demo).toContain("bm-demo-unified");
  });
  it("explains the actual problems with posting, approval, scheduling and multiple brands",()=>{
    const home=read("src/app/page.tsx");
    const demo=read("src/components/marketing/social-story.tsx");
    const css=read("src/app/brandmind-social-story.css");
    expect(home).toContain("All your social media.");
    expect(home).toContain("Start creating");
    expect(home).toContain("Public ChatGPT plugin approval is pending");
    expect(home).toContain("AGENCIES");
    expect(home).toContain("year-long");
    expect(demo).toContain("SocialPlatformIcon");
    expect(demo).toContain("nothing is published");
    expect(demo).toContain("aria-pressed");
    expect(css).toContain("animation-play-state:paused");
    expect(css).toContain("pointer-events:none");
    expect(read("src/app/signup/page.tsx")).toContain("<PostingDemo/>");
    expect(read("src/app/login/page.tsx")).toContain("<SchedulingDemo/>");
  });
  it("builds a reduced-motion-safe cinematic layer without Photex dependencies",()=>{
    const home=read("src/app/page.tsx");
    const canvas=read("src/components/marketing/fluid-cursor-canvas.tsx");
    const css=read("src/app/brandmind-cinematic.css");
    expect(read("src/app/layout.tsx")).toContain("<FluidCursorCanvas");
    expect(home).toContain("bm-site-hero-gridlines");
    expect(canvas).toContain("pointer: fine");
    expect(canvas).toContain("prefers-reduced-motion: reduce");
    expect(canvas).toContain("window.addEventListener");
    expect(canvas).toContain("bm-global-ocean");
    expect(css).toContain(".bm-cinematic-canvas");
    expect(css).toContain(".bm-auth-experience");
    for(const route of ["src/app/login/page.tsx","src/app/signup/page.tsx"]){
      expect(read(route)).toContain("bm-auth-experience");
      expect(read(route)).not.toContain("bm-photex-public");
    }
    const shell=read("src/components/marketing/site-shell.tsx");
    expect(read("src/app/layout.tsx")).toContain("<PublicMotion");
    expect(shell).toContain("Start creating");
  });

  it("opens a public website, not an authenticated dashboard",()=>{
    const home=read("src/app/page.tsx");
    expect(home).toContain("<SiteShell");
    expect(home).toContain('href="/signup"');
    expect(home).toContain('href="/integrations"');
    expect(home).not.toContain('redirect("/dashboard")');
  });
  it("preserves separate product information pages",()=>{
    const shell=read("src/components/marketing/site-shell.tsx");
    expect(shell).toContain('href:"/features"');
    expect(shell).toContain('href:"/workflows"');
    expect(shell).toContain('href:"/integrations"');
    expect(shell).toContain('href="/support"');
    for(const path of ["features","workflows","integrations"]){
      expect(read("src/app/"+path+"/page.tsx")).toContain("SiteShell");
    }
  });
  it("provides discoverable site routes but excludes private endpoints from robots",()=>{
    const sitemap=read("src/app/sitemap.ts");
    for(const path of ["/features","/workflows","/integrations","/support"]){
      expect(sitemap).toContain(path);
    }
    const robots=read("src/app/robots.ts");
    expect(robots).toContain('"/dashboard/"');
    expect(robots).toContain('"/api/"');
    const layout=read("src/app/layout.tsx");
    expect(layout).toContain('brandmind-marketing-site.css');
  });
  it("does not misrepresent pending provider approval",()=>{
    const integrations=read("src/app/integrations/page.tsx");
    expect(integrations).toContain("pending");
    expect(integrations).toContain("provider");
    expect(integrations).toContain("Pinterest");
    expect(integrations).toContain("YouTube");
  });
});
