import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";
import {
  SYNTHETIC_BRAND_1_ID,
  SYNTHETIC_CONTENT_1_ID,
  SYNTHETIC_LEAD_1_ID,
} from "./supabase-mock-server.mjs";

const BASE_URL = process.env.E2E_BASE_URL || "http://127.0.0.1:3000";
const OUT_DIR = path.resolve(process.env.E2E_OUT_DIR || "test-results/ui-audit");
fs.mkdirSync(OUT_DIR, { recursive: true });

const ROUTES = [
  { id: "01-public-home", url: "/", auth: false, mobile: true },
  { id: "02-login", url: "/login", auth: false, mobile: true },
  { id: "03-link-page-public", url: "/l/demo", auth: false, mobile: true },
  { id: "04-kit-page-public", url: "/kit/demo-kit", auth: false, mobile: false },
  { id: "05-dashboard-home", url: "/dashboard", auth: true, mobile: true, darkCheck: true },
  { id: "06-create-hub", url: "/dashboard/create", auth: true, mobile: true },
  { id: "07-content-studio", url: `/dashboard/content-studio?contentId=${SYNTHETIC_CONTENT_1_ID}`, auth: true, mobile: true, darkCheck: true },
  { id: "08-design-studio", url: "/dashboard/design-studio", auth: true, mobile: true, canvasSelector: ".ds-canvas-scroll", darkCheck: true },
  { id: "09-plan-studio", url: "/ideation-studio", auth: true, mobile: true, canvasSelector: ".ar-plan-viewport", darkCheck: true },
  { id: "10-calendar", url: "/dashboard/calendar", auth: true, mobile: true },
  { id: "11-content-library", url: "/dashboard/content", auth: true, mobile: true },
  { id: "12-social-history", url: "/dashboard/social-history", auth: true, mobile: false, darkCheck: true },
  { id: "13-publishing-recovery", url: "/dashboard/publishing/recovery", auth: true, mobile: true, darkCheck: true },
  { id: "14-publishing-visibility", url: "/dashboard/publishing/visibility", auth: true, mobile: false },
  { id: "15-publishing-certification", url: "/dashboard/publishing/certification", auth: true, mobile: false },
  { id: "16-analytics", url: "/dashboard/analytics", auth: true, mobile: true, darkCheck: true },
  { id: "17-intelligence", url: "/dashboard/intelligence", auth: true, mobile: false },
  { id: "18-brands-directory", url: "/dashboard/brands", auth: true, mobile: true, darkCheck: true },
  { id: "19-brand-detail", url: `/dashboard/brands/${SYNTHETIC_BRAND_1_ID}`, auth: true, mobile: false },
  { id: "20-social-accounts", url: "/dashboard/social-accounts", auth: true, mobile: true },
  { id: "21-integrations", url: "/dashboard/integrations", auth: true, mobile: false },
  { id: "22-community", url: "/dashboard/community", auth: true, mobile: false },
  { id: "23-crm-overview", url: "/dashboard/crm", auth: true, mobile: true, darkCheck: true },
  { id: "24-crm-inbox", url: "/dashboard/crm/inbox", auth: true, mobile: true },
  { id: "25-crm-contact", url: `/dashboard/crm/contacts/${SYNTHETIC_LEAD_1_ID}?brand=${SYNTHETIC_BRAND_1_ID}`, auth: true, mobile: false },
  { id: "26-agents", url: "/dashboard/agents", auth: true, mobile: false },
  { id: "27-growth-hub", url: "/dashboard/growth", auth: true, mobile: true, darkCheck: true },
  { id: "28-plans-usage", url: "/dashboard/plans", auth: true, mobile: true, darkCheck: true },
  { id: "29-settings", url: "/dashboard/settings", auth: true, mobile: true },
  { id: "30-tools", url: "/dashboard/tools", auth: true, mobile: false },
  { id: "31-onboarding", url: "/dashboard/onboarding?mode=edit&step=role", auth: true, mobile: false },
];

function launchExecutable() {
  const candidates = [
    process.env.CHROMIUM_PATH,
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p));
}

async function inspectPage(page, canvasSelector) {
  return page.evaluate((sel) => {
    const doc = document.documentElement;
    const overflowPx = Math.max(0, doc.scrollWidth - window.innerWidth);
    const controls = Array.from(
      document.querySelectorAll("button, a.bm-nav-link, a.ar-flow-primary, a.ar-launcher-tile, a.ar-create-primary, a.ar-create-secondary, .bm-brand-tab, .bm-publishing-nav-tabs a, .ar-settings-nav a"),
    );
    const visibleControls = controls.filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
    const iconBacked = visibleControls.filter((el) => Boolean(el.querySelector("svg")));
    const canvasEl = sel ? document.querySelector(sel) : null;
    const canvasRect = canvasEl ? canvasEl.getBoundingClientRect() : null;
    const h1 = document.querySelector("h1");
    return {
      title: document.title,
      h1Text: h1 ? h1.textContent?.trim() : null,
      overflowPx,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      visibleButtonCount: visibleControls.length,
      iconBackedButtonCount: iconBacked.length,
      iconCoveragePct: visibleControls.length
        ? Math.round((iconBacked.length / visibleControls.length) * 100)
        : 100,
      canvasHeightPx: canvasRect ? Math.round(canvasRect.height) : null,
      canvasHeightPct: canvasRect ? Math.round((canvasRect.height / window.innerHeight) * 100) : null,
    };
  }, canvasSelector || null);
}

async function main() {
  const executablePath = launchExecutable();
  const browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });

  const report = [];
  let fatalErrors = 0;

  try {
    const authContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const authPage = await authContext.newPage();
    await authPage.goto(`${BASE_URL}/login`, { waitUntil: "networkidle" });
    await authPage.fill('input[name="email"]', "synthetic@brandmind.test");
    await authPage.fill('input[name="password"]', "SyntheticPass123!");
    await Promise.all([
      authPage.waitForURL((u) => u.pathname.startsWith("/dashboard"), { timeout: 20_000 }),
      authPage.click('button[type="submit"]'),
    ]);
    await authPage.waitForLoadState("networkidle");
    const storageState = await authContext.storageState();
    await authContext.close();

    const desktopContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState });
    for (const route of ROUTES) {
      const page = await desktopContext.newPage();
      const consoleErrors = [];
      const pageErrors = [];
      const serverErrors = [];
      page.on("console", (msg) => {
        if (msg.type() === "error") consoleErrors.push(msg.text());
      });
      page.on("pageerror", (err) => pageErrors.push(err.message));
      page.on("response", (resp) => {
        if (resp.status() >= 500 && !resp.url().includes("favicon")) {
          serverErrors.push(`${resp.status()} ${resp.url()}`);
        }
      });

      const resp = await page.goto(`${BASE_URL}${route.url}`, { waitUntil: "networkidle", timeout: 25_000 });
      await page.waitForTimeout(250);
      const metrics = await inspectPage(page, route.canvasSelector);
      await page.screenshot({ path: path.join(OUT_DIR, `desktop-${route.id}.png`), fullPage: false });

      let darkVerified = null;
      if (route.darkCheck) {
        const themeBtn = page.locator('button[title="Change appearance"], button[aria-haspopup="menu"]:has-text("Light"), button[aria-haspopup="menu"]:has-text("Dark")').first();
        if (await themeBtn.count()) {
          await themeBtn.click();
          await page.waitForTimeout(150);
          const darkItem = page.locator('button[role="menuitem"]:has-text("Dark")').first();
          if (await darkItem.count()) {
            await darkItem.click();
            await page.waitForTimeout(220);
            darkVerified = await page.evaluate(() => document.querySelector('[data-theme]')?.getAttribute('data-theme'));
            await page.screenshot({ path: path.join(OUT_DIR, `desktop-${route.id}-dark.png`), fullPage: false });
            await themeBtn.click();
            await page.waitForTimeout(100);
            const lightItem = page.locator('button[role="menuitem"]:has-text("Light")').first();
            if (await lightItem.count()) await lightItem.click();
          }
        }
      }

      const status = resp ? resp.status() : 0;
      if (status >= 500 || pageErrors.length > 0 || serverErrors.length > 0) fatalErrors += 1;
      report.push({
        viewport: "desktop",
        id: route.id,
        url: route.url,
        finalUrl: page.url(),
        status,
        darkVerified,
        consoleErrors,
        pageErrors,
        serverErrors,
        ...metrics,
      });
      await page.close();
    }
    await desktopContext.close();

    const mobileContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      storageState,
    });
    for (const route of ROUTES.filter((r) => r.mobile)) {
      const page = await mobileContext.newPage();
      const pageErrors = [];
      page.on("pageerror", (err) => pageErrors.push(err.message));
      const resp = await page.goto(`${BASE_URL}${route.url}`, { waitUntil: "networkidle", timeout: 25_000 });
      await page.waitForTimeout(200);
      const metrics = await inspectPage(page, route.canvasSelector);
      await page.screenshot({ path: path.join(OUT_DIR, `mobile-${route.id}.png`), fullPage: false });
      const status = resp ? resp.status() : 0;
      if (status >= 500 || pageErrors.length > 0) fatalErrors += 1;
      report.push({
        viewport: "mobile",
        id: route.id,
        url: route.url,
        finalUrl: page.url(),
        status,
        pageErrors,
        ...metrics,
      });
      await page.close();
    }
    await mobileContext.close();

    // Interactive synthetic acceptance checks (Stage 6 coverage)
    const e2eContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState });
    const e2ePage = await e2eContext.newPage();
    await e2ePage.goto(`${BASE_URL}/dashboard/calendar`, { waitUntil: "networkidle" });
    await e2ePage.click('button:has-text("Week")');
    await e2ePage.click('button:has-text("Agenda")');
    await e2ePage.goto(`${BASE_URL}/dashboard/design-studio`, { waitUntil: "networkidle" });
    const beforeDs = await inspectPage(e2ePage, ".ds-canvas-scroll");
    const focusBtn = e2ePage.locator('button[aria-label*="Focus" i], button[aria-label*="Full window" i], button:has-text("Focus")').first();
    let focusDs = beforeDs;
    if (await focusBtn.count()) {
      await focusBtn.click();
      await e2ePage.waitForTimeout(220);
      focusDs = await inspectPage(e2ePage, ".ds-canvas-scroll");
    }
    await e2ePage.goto(`${BASE_URL}/ideation-studio`, { waitUntil: "networkidle" });
    const beforePlan = await inspectPage(e2ePage, ".ar-plan-viewport");
    const hideMapsBtn = e2ePage.locator('button:has-text("Hide maps")').first();
    let expandedPlan = beforePlan;
    if (await hideMapsBtn.count()) {
      await hideMapsBtn.click();
      await e2ePage.waitForTimeout(200);
      expandedPlan = await inspectPage(e2ePage, ".ar-plan-viewport");
    }
    await e2eContext.close();

    report.push({
      viewport: "e2e-interaction",
      id: "studio-canvas-expansion",
      designBeforeCanvasPx: beforeDs.canvasHeightPx,
      designFocusCanvasPx: focusDs.canvasHeightPx,
      designBeforeCanvasPct: beforeDs.canvasHeightPct,
      designFocusCanvasPct: focusDs.canvasHeightPct,
      planBeforeCanvasPct: beforePlan.canvasHeightPct,
      planExpandedCanvasPct: expandedPlan.canvasHeightPct,
      overflowPx: 0,
      status: 200,
    });
  } finally {
    await browser.close();
  }

  fs.writeFileSync(path.join(OUT_DIR, "report.json"), JSON.stringify(report, null, 2));
  const views = report.filter((r) => r.viewport === "desktop" || r.viewport === "mobile");
  const overflows = views.filter((r) => r.overflowPx > 1);
  const avgIconPct = Math.round(
    views.reduce((s, r) => s + (r.iconCoveragePct ?? 0), 0) / Math.max(1, views.length),
  );
  const ds = views.find((r) => r.viewport === "desktop" && r.id === "08-design-studio");
  const ps = views.find((r) => r.viewport === "desktop" && r.id === "09-plan-studio");
  const darkChecked = views.filter((r) => r.viewport === "desktop" && r.darkVerified !== null && r.darkVerified !== undefined);
  const darkOk = darkChecked.filter((r) => r.darkVerified === "obsidian");
  const focusMetric = report.find((r) => r.viewport === "e2e-interaction");
  const summaryLine = `Views=${views.length} Fatal=${fatalErrors} Overflows=${overflows.length} AvgIconPct=${avgIconPct}% DesignCanvas=${ds?.canvasHeightPct ?? "?"}% DesignFocus=${focusMetric?.designFocusCanvasPct ?? "?"}% PlanCanvas=${ps?.canvasHeightPct ?? "?"}% PlanExpanded=${focusMetric?.planExpandedCanvasPct ?? "?"}% DarkVerified=${darkOk.length}/${darkChecked.length}`;
  console.log(summaryLine);
  if (process.env.GITHUB_ACTIONS) {
    console.log(`::notice title=UI Audit Summary::${summaryLine}`);
    if (overflows.length) {
      console.log(`::warning title=UI Overflow Views::${overflows.map((o) => `${o.viewport}:${o.id}(+${o.overflowPx}px)`).join(", ")}`);
    }
    const lowIcons = views.filter((v) => v.viewport === "desktop" && v.visibleButtonCount > 0 && v.iconCoveragePct < 75);
    if (lowIcons.length) {
      console.log(`::notice title=Low Icon Coverage Views::${lowIcons.map((v) => `${v.id}:${v.iconCoveragePct}%`).join(", ")}`);
    }
  }
  if (fatalErrors > 0 || (process.env.E2E_STRICT === "1" && overflows.length > 0)) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
