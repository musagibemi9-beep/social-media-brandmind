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
  for(const route of ["src/app/page.tsx","src/app/login/page.tsx","src/app/signup/page.tsx"]){
    expect(src(route)).toContain("bm-photex-public");
  }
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
