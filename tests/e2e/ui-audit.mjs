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
  { id: "04-kit-page-public", url: "/kit/demo-kit", auth: false, mobile: true },
  { id: "05-dashboard-home", url: "/dashboard", auth: true, mobile: true, darkCheck: true },
  { id: "06-create-hub", url: "/dashboard/create", auth: true, mobile: true },
  { id: "07-content-studio", url: `/dashboard/content-studio?contentId=${SYNTHETIC_CONTENT_1_ID}`, auth: true, mobile: true, darkCheck: true },
  { id: "08-design-studio", url: "/dashboard/design-studio", auth: true, mobile: true, canvasSelector: ".ds-canvas-scroll", darkCheck: true },
  { id: "09-plan-studio", url: "/ideation-studio", auth: true, mobile: true, canvasSelector: ".ar-plan-viewport", darkCheck: true },
  { id: "10-calendar", url: "/dashboard/calendar", auth: true, mobile: true },
  { id: "11-content-library", url: "/dashboard/content", auth: true, mobile: true },
  { id: "12-social-history", url: "/dashboard/social-history", auth: true, mobile: true, darkCheck: true },
  { id: "13-publishing-recovery", url: "/dashboard/publishing/recovery", auth: true, mobile: true, darkCheck: true },
  { id: "14-publishing-visibility", url: "/dashboard/publishing/visibility", auth: true, mobile: true },
  { id: "15-publishing-certification", url: "/dashboard/publishing/certification", auth: true, mobile: true },
  { id: "16-analytics", url: "/dashboard/analytics", auth: true, mobile: true, darkCheck: true },
  { id: "17-intelligence", url: "/dashboard/intelligence", auth: true, mobile: true },
  { id: "18-brands-directory", url: "/dashboard/brands", auth: true, mobile: true, darkCheck: true },
  { id: "19-brand-detail", url: `/dashboard/brands/${SYNTHETIC_BRAND_1_ID}`, auth: true, mobile: true },
  { id: "20-social-accounts", url: "/dashboard/social-accounts", auth: true, mobile: true },
  { id: "21-integrations", url: "/dashboard/integrations", auth: true, mobile: true },
  { id: "22-community", url: "/dashboard/community", auth: true, mobile: true },
  { id: "23-crm-overview", url: "/dashboard/crm", auth: true, mobile: true, darkCheck: true },
  { id: "24-crm-inbox", url: "/dashboard/crm/inbox", auth: true, mobile: true },
  { id: "25-crm-contact", url: `/dashboard/crm/contacts/${SYNTHETIC_LEAD_1_ID}?brand=${SYNTHETIC_BRAND_1_ID}`, auth: true, mobile: true },
  { id: "26-agents", url: "/dashboard/agents", auth: true, mobile: true },
  { id: "27-growth-hub", url: "/dashboard/growth", auth: true, mobile: true, darkCheck: true },
  { id: "28-plans-usage", url: "/dashboard/plans", auth: true, mobile: true, darkCheck: true },
  { id: "29-settings", url: "/dashboard/settings", auth: true, mobile: true },
  { id: "30-tools", url: "/dashboard/tools", auth: true, mobile: true },
  { id: "31-onboarding", url: "/dashboard/onboarding?mode=edit&step=role", auth: true, mobile: true },
  { id: "32-features", url: "/features", auth: false, mobile: true },
  { id: "33-workflows", url: "/workflows", auth: false, mobile: true },
  { id: "34-integrations-public", url: "/integrations", auth: false, mobile: true },
  { id: "35-signup", url: "/signup", auth: false, mobile: true },
  { id: "36-support", url: "/support", auth: false, mobile: true },
  { id: "37-privacy", url: "/privacy-policy", auth: false, mobile: false },
  { id: "38-terms", url: "/terms-of-service", auth: false, mobile: false },
  { id: "39-ideas-hub", url: "/dashboard/ideas", auth: true, mobile: true },
  { id: "40-brand-identity", url: `/dashboard/brands/${SYNTHETIC_BRAND_1_ID}/identity`, auth: true, mobile: true },
  { id: "41-brand-knowledge", url: `/dashboard/brands/${SYNTHETIC_BRAND_1_ID}/knowledge`, auth: true, mobile: true },
  { id: "42-brand-profile", url: `/dashboard/brands/${SYNTHETIC_BRAND_1_ID}/profile`, auth: true, mobile: true },
  { id: "43-brand-status", url: `/dashboard/brands/${SYNTHETIC_BRAND_1_ID}/brand-status`, auth: true, mobile: true },
  { id: "44-brand-social", url: `/dashboard/brands/${SYNTHETIC_BRAND_1_ID}/social-accounts`, auth: true, mobile: true },
  { id: "45-brand-brain", url: `/dashboard/brands/${SYNTHETIC_BRAND_1_ID}/brain-setup`, auth: true, mobile: true },
  { id: "46-analytics-youtube", url: "/dashboard/analytics/youtube", auth: true, mobile: true },
  { id: "47-crm-whatsapp", url: "/dashboard/crm/whatsapp", auth: true, mobile: true },
  { id: "48-crm-instagram", url: "/dashboard/crm/instagram", auth: true, mobile: true },
  { id: "49-crm-messenger", url: "/dashboard/crm/messenger", auth: true, mobile: true },
  { id: "50-settings-replies", url: "/dashboard/settings/replies", auth: true, mobile: true },
  { id: "51-linkedin-pages", url: "/dashboard/linkedin-pages", auth: true, mobile: true },
  { id: "52-pilot-demos", url: "/dashboard/pilot-demos", auth: true, mobile: true, darkCheck: true },
  { id: "53-admin-console", url: "/admin", auth: true, mobile: true },
  { id: "54-support-auth", url: "/support", auth: true, mobile: true },
];

const CROSS_STUDIO_EXPECTATIONS = [
  {
    url: "/ideation-studio",
    links: ["/dashboard/design-studio", "/dashboard/content-studio", "/dashboard/create"],
  },
  {
    url: "/dashboard/design-studio",
    links: ["/dashboard/content-studio", "/ideation-studio", "/dashboard/calendar"],
  },
  {
    url: `/dashboard/content-studio?contentId=${SYNTHETIC_CONTENT_1_ID}`,
    links: ["/dashboard/design-studio", "/ideation-studio", "/dashboard/calendar", "/dashboard/tools"],
  },
  {
    url: "/dashboard/content",
    links: ["/dashboard/content-studio", "/dashboard/design-studio", "/ideation-studio", "/dashboard/calendar", "/dashboard/tools"],
  },
  {
    url: "/dashboard/community",
    links: ["/dashboard/crm/inbox", "/dashboard/analytics", "/dashboard/content-studio"],
  },
  {
    url: "/dashboard/crm",
    links: ["/dashboard/crm/inbox", "/dashboard/community", "/dashboard/analytics", "/dashboard/content-studio"],
  },
  {
    url: "/dashboard/analytics",
    links: ["/dashboard/community", "/dashboard/crm", "/dashboard/publishing/visibility", "/dashboard/content-studio"],
  },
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

    const mainRoot = document.querySelector("main") || document.body;
    const mainText = (mainRoot.innerText || "").replace(/\s+/g, " ").trim();
    const mainWords = mainText ? mainText.split(" ").length : 0;

    const visibleParagraphs = Array.from(mainRoot.querySelectorAll("p")).filter((p) => {
      const r = p.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
    const verboseParagraphCount = visibleParagraphs.filter((p) => {
      const words = (p.innerText || "").trim().split(/\s+/).filter(Boolean).length;
      return words > 42;
    }).length;

    const mainButtons = Array.from(mainRoot.querySelectorAll("button, a.ar-flow-primary, a.ar-create-primary, a.ar-create-secondary")).filter((b) => {
      const r = b.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
    const longButtonLabelCount = mainButtons.filter((b) => {
      const words = (b.innerText || "").trim().split(/\s+/).filter(Boolean).length;
      return words > 6;
    }).length;

    const smallTouchTargetCount =
      window.innerWidth <= 480
        ? mainButtons.filter((b) => {
            const r = b.getBoundingClientRect();
            return r.height < 32 || r.width < 32;
          }).length
        : 0;

    const brokenImageCount = Array.from(document.querySelectorAll("img")).filter((img) => {
      const r = img.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && img.complete && img.naturalWidth === 0;
    }).length;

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
      mainWords,
      verboseParagraphCount,
      longButtonLabelCount,
      smallTouchTargetCount,
      brokenImageCount,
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
  const routeErrors = [];
  const recordRouteError = (label, err) => {
    const msg = err instanceof Error ? err.message.split("\n")[0] : String(err);
    const entry = `${label}: ${msg}`;
    routeErrors.push(entry);
    console.error(`[ui-audit] ${entry}`);
    if (process.env.GITHUB_ACTIONS) {
      console.log(`::error title=UI Audit Error (${label})::${msg.slice(0, 400)}`);
    }
    fatalErrors += 1;
  };

  try {
    // 1. Unauthenticated public route verification
    const publicContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const publicResults = [];
    for (const pubUrl of ["/", "/features", "/workflows", "/integrations", "/l/demo", "/kit/demo-kit"]) {
      const p = await publicContext.newPage();
      try {
        const resp = await p.goto(`${BASE_URL}${pubUrl}`, { waitUntil: "networkidle", timeout: 25_000 });
        const status = resp ? resp.status() : 0;
        const landed = new URL(p.url()).pathname;
        const ok = status < 400 && !landed.startsWith("/login");
        if (!ok) fatalErrors += 1;
        publicResults.push({ url: pubUrl, status, landed, ok });
      } catch (err) {
        recordRouteError(`public:${pubUrl}`, err);
        publicResults.push({ url: pubUrl, status: 0, landed: "error", ok: false });
      } finally {
        await p.close();
      }
    }
    await publicContext.close();

    // 2. Authenticate once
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

    // 3. Desktop sweep + dark mode verification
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

      try {
        const resp = await page.goto(`${BASE_URL}${route.url}`, { waitUntil: "networkidle", timeout: 25_000 });
        await page.waitForTimeout(250);
        const metrics = await inspectPage(page, route.canvasSelector);
        await page.screenshot({ path: path.join(OUT_DIR, `desktop-${route.id}.png`), fullPage: false });

        let darkVerified = null;
        if (route.darkCheck) {
          try {
            const themeBtn = page.locator('button[title="Change appearance"], button[aria-haspopup="menu"]:has-text("Light"), button[aria-haspopup="menu"]:has-text("Dark")').first();
            if (await themeBtn.count()) {
              await themeBtn.click({ timeout: 5_000 });
              await page.waitForTimeout(150);
              const darkItem = page.locator('button[role="menuitem"]:has-text("Dark")').first();
              if (await darkItem.count()) {
                await darkItem.click({ timeout: 5_000 });
                await page.waitForTimeout(220);
                darkVerified = await page.evaluate(() => document.querySelector('[data-theme]')?.getAttribute('data-theme'));
                await page.screenshot({ path: path.join(OUT_DIR, `desktop-${route.id}-dark.png`), fullPage: false });
                await themeBtn.click({ timeout: 5_000 });
                await page.waitForTimeout(100);
                const lightItem = page.locator('button[role="menuitem"]:has-text("Light")').first();
                if (await lightItem.count()) await lightItem.click({ timeout: 5_000 });
              }
            }
          } catch (err) {
            pageErrors.push(`darkCheck: ${err instanceof Error ? err.message.split("\n")[0] : String(err)}`);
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
      } catch (err) {
        recordRouteError(`desktop:${route.id}`, err);
        report.push({
          viewport: "desktop",
          id: route.id,
          url: route.url,
          finalUrl: page.url(),
          status: 0,
          darkVerified: null,
          consoleErrors,
          pageErrors: [...pageErrors, err instanceof Error ? err.message.split("\n")[0] : String(err)],
          serverErrors,
          overflowPx: 0,
          brokenImageCount: 0,
          iconCoveragePct: 0,
          mainWords: 0,
          verboseParagraphCount: 0,
          longButtonLabelCount: 0,
          smallTouchTargetCount: 0,
        });
      } finally {
        await page.close();
      }
    }
    await desktopContext.close();

    // 4. Mobile sweep across all responsive routes
    const mobileContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      storageState,
    });
    for (const route of ROUTES.filter((r) => r.mobile)) {
      const page = await mobileContext.newPage();
      const pageErrors = [];
      const serverErrors = [];
      page.on("pageerror", (err) => pageErrors.push(err.message));
      page.on("response", (resp) => {
        if (resp.status() >= 500 && !resp.url().includes("favicon")) {
          serverErrors.push(`${resp.status()} ${resp.url()}`);
        }
      });
      try {
        const resp = await page.goto(`${BASE_URL}${route.url}`, { waitUntil: "networkidle", timeout: 25_000 });
        await page.waitForTimeout(200);
        const metrics = await inspectPage(page, route.canvasSelector);
        await page.screenshot({ path: path.join(OUT_DIR, `mobile-${route.id}.png`), fullPage: false });
        const status = resp ? resp.status() : 0;
        if (status >= 500 || pageErrors.length > 0 || serverErrors.length > 0) fatalErrors += 1;
        report.push({
          viewport: "mobile",
          id: route.id,
          url: route.url,
          finalUrl: page.url(),
          status,
          pageErrors,
          serverErrors,
          ...metrics,
        });
      } catch (err) {
        recordRouteError(`mobile:${route.id}`, err);
        report.push({
          viewport: "mobile",
          id: route.id,
          url: route.url,
          finalUrl: page.url(),
          status: 0,
          pageErrors: [...pageErrors, err instanceof Error ? err.message.split("\n")[0] : String(err)],
          serverErrors,
          overflowPx: 0,
          brokenImageCount: 0,
          iconCoveragePct: 0,
          mainWords: 0,
          verboseParagraphCount: 0,
          longButtonLabelCount: 0,
          smallTouchTargetCount: 0,
        });
      } finally {
        await page.close();
      }
    }
    await mobileContext.close();

    // 5. Interactive studio expansion & cross-studio link verification
    const e2eContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState });
    const e2ePage = await e2eContext.newPage();
    let beforeDs = { canvasHeightPx: null, canvasHeightPct: null };
    let focusDs = { canvasHeightPx: null, canvasHeightPct: null };
    let beforePlan = { canvasHeightPct: null };
    let expandedPlan = { canvasHeightPct: null };
    const crossStudioChecks = [];

    try {
      await e2ePage.goto(`${BASE_URL}/dashboard/calendar`, { waitUntil: "networkidle", timeout: 25_000 });
      await e2ePage.click('button:has-text("Week")', { timeout: 10_000 });
      await e2ePage.click('button:has-text("Agenda")', { timeout: 10_000 });
    } catch (err) {
      recordRouteError("e2e:calendar", err);
    }

    try {
      await e2ePage.goto(`${BASE_URL}/dashboard/design-studio`, { waitUntil: "networkidle", timeout: 25_000 });
      beforeDs = await inspectPage(e2ePage, ".ds-canvas-scroll");
      const focusBtn = e2ePage.locator('button[aria-label*="Focus" i], button[aria-label*="Full window" i], button:has-text("Focus")').first();
      focusDs = beforeDs;
      if (await focusBtn.count()) {
        await focusBtn.click({ timeout: 10_000 });
        await e2ePage.waitForTimeout(220);
        focusDs = await inspectPage(e2ePage, ".ds-canvas-scroll");
      }
    } catch (err) {
      recordRouteError("e2e:design-studio", err);
    }

    try {
      await e2ePage.goto(`${BASE_URL}/ideation-studio`, { waitUntil: "networkidle", timeout: 25_000 });
      beforePlan = await inspectPage(e2ePage, ".ar-plan-viewport");
      const hideMapsBtn = e2ePage.locator('button:has-text("Hide maps")').first();
      expandedPlan = beforePlan;
      if (await hideMapsBtn.count()) {
        await hideMapsBtn.click({ timeout: 10_000 });
        await e2ePage.waitForTimeout(200);
        expandedPlan = await inspectPage(e2ePage, ".ar-plan-viewport");
      }
    } catch (err) {
      recordRouteError("e2e:ideation-studio", err);
    }

    for (const spec of CROSS_STUDIO_EXPECTATIONS) {
      try {
        await e2ePage.goto(`${BASE_URL}${spec.url}`, { waitUntil: "networkidle", timeout: 25_000 });
        const hrefs = await e2ePage.evaluate(() =>
          Array.from(document.querySelectorAll("a[href]")).map((a) => a.getAttribute("href") || ""),
        );
        const missing = spec.links.filter((prefix) => !hrefs.some((h) => h.startsWith(prefix)));
        if (missing.length > 0) fatalErrors += 1;
        crossStudioChecks.push({ url: spec.url, missing, ok: missing.length === 0 });
      } catch (err) {
        recordRouteError(`cross:${spec.url}`, err);
        crossStudioChecks.push({ url: spec.url, missing: spec.links, ok: false });
      }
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
      publicUnauthResults: publicResults,
      crossStudioChecks,
      routeErrors,
      overflowPx: 0,
      status: 200,
    });
  } finally {
    await browser.close();
  }

  fs.writeFileSync(path.join(OUT_DIR, "report.json"), JSON.stringify(report, null, 2));
  const views = report.filter((r) => r.viewport === "desktop" || r.viewport === "mobile");
  const desktopViews = views.filter((r) => r.viewport === "desktop");
  const mobileViews = views.filter((r) => r.viewport === "mobile");
  const overflows = views.filter((r) => r.overflowPx > 1);
  const brokenImagesTotal = views.reduce((s, r) => s + (r.brokenImageCount ?? 0), 0);
  const avgIconPct = Math.round(
    views.reduce((s, r) => s + (r.iconCoveragePct ?? 0), 0) / Math.max(1, views.length),
  );
  const avgMainWords = Math.round(
    desktopViews.reduce((s, r) => s + (r.mainWords ?? 0), 0) / Math.max(1, desktopViews.length),
  );
  const maxMainWords = Math.max(0, ...desktopViews.map((r) => r.mainWords ?? 0));
  const verboseParagraphTotal = desktopViews.reduce((s, r) => s + (r.verboseParagraphCount ?? 0), 0);
  const longButtonTotal = desktopViews.reduce((s, r) => s + (r.longButtonLabelCount ?? 0), 0);
  const smallMobileTouchTargets = mobileViews.reduce((s, r) => s + (r.smallTouchTargetCount ?? 0), 0);

  const ds = desktopViews.find((r) => r.id === "08-design-studio");
  const ps = desktopViews.find((r) => r.id === "09-plan-studio");
  const darkChecked = desktopViews.filter((r) => r.darkVerified !== null && r.darkVerified !== undefined);
  const darkOk = darkChecked.filter((r) => r.darkVerified === "obsidian");
  const interaction = report.find((r) => r.viewport === "e2e-interaction");
  const crossOk = interaction?.crossStudioChecks?.filter((c) => c.ok).length ?? 0;
  const crossTotal = interaction?.crossStudioChecks?.length ?? 0;
  const pubOk = interaction?.publicUnauthResults?.filter((p) => p.ok).length ?? 0;
  const pubTotal = interaction?.publicUnauthResults?.length ?? 0;

  const summaryObj = {
    totalViews: views.length,
    desktopViews: desktopViews.length,
    mobileViews: mobileViews.length,
    fatalErrors,
    overflowCount: overflows.length,
    overflowViews: overflows.map((o) => `${o.viewport}:${o.id}(+${o.overflowPx}px)`),
    avgIconPct,
    avgMainWords,
    maxMainWords,
    verboseParagraphTotal,
    longButtonTotal,
    smallMobileTouchTargets,
    brokenImagesTotal,
    designCanvasPct: ds?.canvasHeightPct ?? null,
    designFocusPct: interaction?.designFocusCanvasPct ?? null,
    planCanvasPct: ps?.canvasHeightPct ?? null,
    planExpandedPct: interaction?.planExpandedCanvasPct ?? null,
    darkVerified: `${darkOk.length}/${darkChecked.length}`,
    crossStudioVerified: `${crossOk}/${crossTotal}`,
    publicUnauthVerified: `${pubOk}/${pubTotal}`,
  };
  fs.writeFileSync(path.join(OUT_DIR, "metrics-summary.json"), JSON.stringify(summaryObj, null, 2));

  const summaryLine = `Views=${views.length} (${desktopViews.length}d/${mobileViews.length}m) Fatal=${fatalErrors} Overflows=${overflows.length} AvgIconPct=${avgIconPct}% AvgWords=${avgMainWords} VerboseP=${verboseParagraphTotal} LongCTA=${longButtonTotal} BrokenImg=${brokenImagesTotal} DesignCanvas=${ds?.canvasHeightPct ?? "?"}% DesignFocus=${interaction?.designFocusCanvasPct ?? "?"}% PlanCanvas=${ps?.canvasHeightPct ?? "?"}% PlanExpanded=${interaction?.planExpandedCanvasPct ?? "?"}% DarkVerified=${darkOk.length}/${darkChecked.length} CrossStudio=${crossOk}/${crossTotal} Public=${pubOk}/${pubTotal}`;
  console.log(summaryLine);
  const fatalViews = report.filter(
    (r) =>
      (r.viewport === "desktop" || r.viewport === "mobile") &&
      (r.status >= 500 || (r.pageErrors?.length ?? 0) > 0 || (r.serverErrors?.length ?? 0) > 0),
  );
  if (fatalViews.length) {
    const details = fatalViews.map((v) => `${v.viewport}:${v.id}(status=${v.status},pe=${(v.pageErrors ?? []).join(";")},se=${(v.serverErrors ?? []).join(";")})`).join(" | ");
    console.error(`Fatal views: ${details}`);
    if (process.env.GITHUB_ACTIONS) {
      console.log(`::warning title=Fatal Views::${details}`);
    }
  }
  if (process.env.GITHUB_ACTIONS) {
    console.log(`::notice title=UI Audit Summary::${summaryLine}`);
    if (overflows.length) {
      console.log(`::warning title=UI Overflow Views::${overflows.map((o) => `${o.viewport}:${o.id}(+${o.overflowPx}px)`).join(", ")}`);
    }
    const crossMissing = (interaction?.crossStudioChecks ?? []).filter((c) => !c.ok);
    if (crossMissing.length) {
      console.log(`::warning title=Missing Cross-Studio Links::${crossMissing.map((c) => `${c.url}->${c.missing.join("+")}`).join(", ")}`);
    }
  }
  if (fatalErrors > 0 || brokenImagesTotal > 0 || (process.env.E2E_STRICT === "1" && overflows.length > 0)) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  if (process.env.GITHUB_ACTIONS) {
    const msg = err instanceof Error ? err.message.split("\n")[0] : String(err);
    console.log(`::error title=UI Audit Uncaught Error::${msg.slice(0, 400)}`);
  }
  process.exit(1);
});
