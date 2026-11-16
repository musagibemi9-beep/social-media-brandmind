import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const src = (file: string) => readFileSync(new URL("../../../" + file, import.meta.url), "utf8");
const appDir = new URL("../../app/", import.meta.url);
function allPages(dir:string): string[] {
  return readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
    const file=join(dir,entry.name);
    return entry.isDirectory()?allPages(file):entry.name==="page.tsx"?[file]:[];
  });
}

describe("BrandMind premium studio design system",()=>{
 it("loads one final design layer for every App Router page",()=>{
  const layout=src("src/app/layout.tsx");
  expect(layout.indexOf("brandmind-studio-premium.css")).toBeGreaterThan(layout.indexOf("brandmind-photex-saas.css"));
  expect(allPages(appDir.pathname).length).toBeGreaterThanOrEqual(24);
  expect(layout).toContain('<body className="min-h-full flex flex-col">');
 });
 it("keeps public marketing, login and signup consistent and genuinely compact",()=>{
  const css=src("src/app/brandmind-studio-premium.css");
  for(const name of [".bm-site-home",".bm-auth-page",".bm-auth-story",".bm-auth-entry",".bm-auth-card",".bm-auth-status",".bm-legal-page"]){
    expect(css).toContain(name);
  }
  // Public marketing now uses its own scoped site shell, while authentication
  // pages preserve their established BrandMind design system.
  expect(src("src/app/page.tsx")).toContain("<SiteShell");
  expect(src("src/components/marketing/site-shell.tsx")).toContain("bm-site");
  // BrandMind now has its own identity; auth screens no longer inherit Photex.
  for(const route of ["src/app/login/page.tsx","src/app/signup/page.tsx"]){
    expect(src(route)).toContain("bm-auth-experience");
    expect(src(route)).not.toContain("bm-photex-public");
  }
  expect(src("src/app/layout.tsx")).toContain('brandmind-cinematic.css');
  expect(src("src/app/login/page.tsx")).toContain("bm-auth-card");
  expect(src("src/app/signup/page.tsx")).toContain("bm-auth-card");
  expect(css).toContain("max-width:420px!important");
  expect(css).toContain("min-height:43px");
 });
 it("provides compact sections without losing visual distinctions on working pages",()=>{
  const css=src("src/app/brandmind-studio-premium.css");
  const pageClasses=[".bm-dashboard-v4",".bm-v4-hero",".bm-v4-metric",".bm-analytics",
   ".bm-calendar-page",".bm-accounts-page",".bm-brands-page",".bm-library-page",
   ".bm-content-studio",".bm-photex-ideation"];
  for(const cls of pageClasses)expect(css).toContain(cls);
  expect(css).toContain("grid-template-columns:repeat(3,minmax(0,1fr))");
  expect(src("src/app/dashboard/page.tsx")).not.toContain('href="/plan-studio"');
  expect(src("src/app/dashboard/page.tsx")).toContain('href:"/ideation-studio"');
  expect(src("src/app/dashboard/dashboard-shell.tsx")).toContain('aria-current={active ? "page" : undefined}');
 });
 it("has accessible functional colors and respects user motion preferences",()=>{
  const css=src("src/app/brandmind-studio-premium.css");
  for(const token of ["--bm6-navy","#E78B35","--bm6-teal","#177A53","#A45D16","#B34253"]){
    expect(css).toContain(token);
  }
  expect(css).toContain("prefers-reduced-motion:reduce");
  expect(css).toContain("focus-visible");
  expect(css).toContain("outline:3px");
  expect(css).toContain("@media(max-width:740px)");
  expect(css).toContain("@media(max-width:400px)");
  expect(css).not.toContain("scroll-behavior:smooth!important");
 });
 it("keeps advanced Ideation filters accessible without crowding the canvas",()=>{
  const studio=src("src/components/ideas-studio.tsx");
  const css=src("src/app/brandmind-studio-premium.css");
  expect(studio).toContain('<details className="bm-ideation-filters">');
  expect(studio).toContain('className="bm-ideation-filter-controls');
  expect(studio).toContain('className="bm-ideation-results-nav');
  expect(studio).toContain('aria-label="Filter by status"');
  expect(studio).toContain('aria-label="Filter by field or medium"');
  expect(studio).toContain('aria-label="Filter by priority"');
  expect(studio).toContain('setFavoritesOnly(false)');
  expect(studio).toContain('setStatusFilter("All")');
  expect(studio).toContain('setPlatformFilter("All")');
  expect(studio).toContain('setPriorityFilter("All")');
  expect(studio).toContain('aria-label="Previous matching idea"');
  expect(studio).toContain('aria-label="Next matching idea"');
  expect(css).toContain('.bm-photex-ideation .bm-ideation-filter-controls');
  expect(css).toContain('max-width:calc(100vw - 20px)');
 });
 it("prevents white-on-white navigation in Studio Light and keeps laptop layouts compact",()=>{
  const css=src("src/app/brandmind-studio-premium.css");
  const shell=src("src/app/dashboard/dashboard-shell.tsx");
  const home=src("src/app/dashboard/page.tsx");
  const calendar=src("src/app/dashboard/calendar/calendar-view.tsx");
  for(const target of [
    '.bm-app[data-theme="pearl"] aside.bm-sidebar',
    '.bm-app[data-theme="pearl"] aside.bm-sidebar nav a[data-nav-section]',
    '.bm-app[data-theme="pearl"] aside.bm-sidebar nav a[data-nav-section][aria-current="page"]',
    '.bm-app[data-theme="pearl"] header.bm-topbar.sticky',
    '.bm-app[data-theme="pearl"] header.bm-topbar.sticky a.bm-top-create',
    '.bm-app .bm-v4-post-grid',
    '.bm-app .bm-calendar-page .bm-calendar-day',
    'overflow-x:clip!important',
    '@media(max-width:760px)',
  ])expect(css).toContain(target);
  expect(css).toContain("min-height:63px!important");
  expect(css).toContain("min-height:51px!important");
  expect(css).toContain("grid-template-columns:repeat(2,minmax(0,1fr))!important");
  expect(shell).toContain('(["pearl", "obsidian"] as const)');
  expect(shell).toContain('theme === "pearl" ? "Light" : "Dark"');
  expect(home).toContain('bm-v4-post-indicator');
  expect(home).not.toContain('bm-v4-post-art"');
  expect(home).toContain('bm-v4-activity-empty');
  expect(calendar).toContain('const visibleCells = Math.ceil((first.getDay() + monthDays) / 7) * 7');
  expect(calendar).not.toContain("length: 42");
  expect(calendar).toContain("data-count={dayItems.length}");
  expect(css).toContain('[data-count]:not([data-count="0"])::after');
  expect(css).toContain('.bm-app[data-theme="pearl"] aside.bm-app-mobile-drawer');
  expect(css).toContain('.bm-app[data-theme="pearl"] aside.bm-app-mobile-drawer a[data-nav-section][aria-current="page"]');
 });
 it("uses readable real contrast pairs, not transparency for nav labels",()=>{
  const luminance=(value:string)=>{
    const rgb=value.replace("#","").match(/.{2}/g)!.map(v=>Number.parseInt(v,16)/255);
    return rgb.map(v=>v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4))
      .reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
  };
  const ratio=(a:string,b:string)=>{
    const [hi,lo]=[luminance(a),luminance(b)].sort((x,y)=>y-x);
    return (hi+.05)/(lo+.05);
  };
  expect(ratio("#DCEAF5","#142B44")).toBeGreaterThanOrEqual(4.5);
  expect(ratio("#162B43","#F4A64D")).toBeGreaterThanOrEqual(4.5);
  expect(ratio("#29455F","#FFFFFF")).toBeGreaterThanOrEqual(4.5);
  expect(ratio("#425C75","#FFFFFF")).toBeGreaterThanOrEqual(4.5);
  expect(ratio("#536A81","#FFFFFF")).toBeGreaterThanOrEqual(4.5);
 });
 it("applies readable compact card styling to every major workspace screen",()=>{
  const css=src("src/app/brandmind-studio-premium.css");
  for(const name of [
   "bm-library-page","bm-accounts-page","bm-brands-page","bm-content-studio",
   "bm-analytics","bm-calendar-page","bm-publishing-recovery-page",
   "bm-publishing-certification-page","bm-visibility-page",
   "bm-saas-settings-page","bm-saas-plans-page","bm-saas-agents-page",
   "bm-dashboard-v4","bm-photex-ideation"
  ])expect(css).toContain(name);
  for(const path of [
   "src/app/dashboard/plans/page.tsx","src/app/dashboard/agents/page.tsx",
   "src/app/dashboard/settings/page.tsx","src/app/dashboard/publishing/recovery/page.tsx",
   "src/app/dashboard/publishing/certification/page.tsx"
  ])expect(src(path)).toContain("-page");
  expect(css).toContain('.bm-app[data-theme="pearl"] .bm-library-page article');
  expect(css).toContain('.bm-app[data-theme="pearl"] .bm-accounts-page .bm-account-card');
  expect(css).toContain('.bm-app[data-theme="pearl"] .bm-brands-page section details');
  expect(css).toContain('.bm-app[data-theme="pearl"] .bm-content-studio section');
  expect(css).toContain("background:#1A3A58!important");
  expect(css).toContain('background:#FFFFFF!important');
  expect(css).toContain("min-height:90px!important");
  expect(css).toContain("@media(max-width:760px)");
  expect(css).toContain("prefers-reduced-motion:reduce");
 });
 it("does not change publishing, payment, provider or authentication workflows for a visual redesign",()=>{
  const main=src("src/app/dashboard/page.tsx");
  const auth=src("src/app/login/page.tsx");
  const sign=src("src/app/signup/page.tsx");
  expect(auth).toContain("action={login}");
  expect(auth).toContain("action={loginWithGoogle}");
  expect(sign).toContain("action={signup}");
  expect(main).toContain('from("content_targets")');
  expect(main).toContain('from("social_accounts")');
 });
});
