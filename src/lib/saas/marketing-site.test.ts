import {describe,expect,it} from "vitest";
import {readFileSync} from "node:fs";

const read=(path:string)=>readFileSync(new URL("../../../"+path,import.meta.url),"utf8");

describe("ARSTARCOM public marketing entry point",()=>{
  it("renders the homepage showcase chapters and reduced-motion scene motion",()=>{
    const home=read("src/app/page.tsx");
    const motion=read("src/app/home-motion.tsx");
    const css=read("src/app/home.module.css");
    for(const id of ["home-heading","reach-heading","publish-heading","track-heading"]){
      expect(home).toContain(`id="${id}"`);
    }
    expect(home).toContain("<HomeMotion");
    expect(home).toContain("<StudioScene/>");
    expect(motion).toContain("prefers-reduced-motion: reduce");
    expect(motion).toContain("addEventListener(\"scroll\"");
    expect(css).toContain("prefers-reduced-motion");
  });
  it("explains supported channels, planning, publishing and performance tracking",()=>{
    const home=read("src/app/page.tsx");
    const demo=read("src/components/marketing/social-story.tsx");
    const css=read("src/app/brandmind-social-story.css");
    expect(home).toContain("ALL IN ONE");
    expect(home).toContain("Start Free");
    expect(home).toContain("Reach more people");
    expect(home).toContain("Create. Schedule. Publish");
    expect(home).toContain("Track your performance");
    expect(home).toContain("SocialPlatformIcon");
    expect(demo).toContain("SocialPlatformIcon");
    expect(demo).toContain("nothing is published");
    expect(demo).toContain("aria-pressed");
    expect(css).toContain("animation-play-state:paused");
    expect(css).toContain("pointer-events:none");
  });
  it("builds a reduced-motion-safe public/auth layer without Photex dependencies",()=>{
    const motion=read("src/app/home-motion.tsx");
    const css=read("src/app/brandmind-cinematic.css");
    expect(read("src/app/layout.tsx")).toContain("<PublicMotion");
    expect(motion).toContain("prefers-reduced-motion: reduce");
    expect(motion).toContain("window.addEventListener");
    expect(css).toContain(".bm-cinematic-canvas");
    expect(css).toContain(".bm-auth-experience");
    for(const route of ["src/app/login/page.tsx","src/app/signup/page.tsx"]){
      expect(read(route)).toContain("arstar-auth-layout");
      expect(read(route)).not.toContain("bm-photex-public");
    }
    expect(read("src/components/marketing/site-shell.tsx")).toContain("Start creating");
  });

  it("opens a public website, not an authenticated dashboard",()=>{
    const home=read("src/app/page.tsx");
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
    expect(robots).toContain('"/dashboard"');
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
