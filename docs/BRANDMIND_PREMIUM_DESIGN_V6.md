# BrandMind Premium Design System — Photex Identity / v6 (2026-11-13)

## Scope and principles
BrandMind remains its own SaaS product, created by Photex Media Services. This design pass is deliberately **visual and navigational only**: no OAuth, social posting, billing, AI agent or authentication logic has changed. New final cascade layer `src/app/brandmind-studio-premium.css` is imported after every previous theme in the single Next.js root `src/app/layout.tsx`, so it applies to all App Router pages while preserving feature-specific components.

### Research basis
- W3C WCAG 2.2 AA, 1.4.3 text contrast: 4.5:1 for normal text, 3:1 for large text; 1.4.1 says color must not be the sole status cue. Source: https://www.w3.org/TR/WCAG22/
- web.dev / MDN: favor `transform` and `opacity` for brief, purposeful animations, and honor `prefers-reduced-motion` in every page. Sources: https://web.dev/articles/animations-overview and https://web.dev/articles/prefers-reduced-motion
- Maintain clear focus indicators on links, buttons and form fields; do not sacrifice legibility to pastel color or larger decorative type.
- Do not invent provider statistics, fake business certifications, payment readiness or real customer testimonials as design ornaments.

## Design tokens
| Role | Token | Hex |
| --- | --- | --- |
| Core brand | Navy | #142E4C |
| Core brand | Orange | #E78B35 |
| Background | Light canvas | #F5F8FB |
| Foreground | Content text | #172B41 |
| Secondary text | Muted | #526A81 |
| Analytics | Teal | #097E82 |
| Creative planning | Violet | #6255A5 |
| Published / success | Green | #177A53 |
| Scheduled / attention | Amber | #A45D16 |
| Failed / error | Rose | #B34253 |

WCAG manual contrast-ratio checks: text #172B41 on #F5F8FB = 13.51:1; muted #526A81 on white = 5.62:1; teal #097E82 on white = 4.86:1; violet #6255A5 on white = 6.25:1; green #177A53 on white = 5.32:1; amber #A45D16 on white = 5.05:1; rose #B34253 on white = 5.50:1; orange #E78B35 on navy #142E4C = 5.34:1. These are sampled key pairings, **not a certificate of site-wide accessibility**.

Base radius 10–14px; body copy generally 12–14px on dense working surfaces, with zoom-safe responsive sizes. Navigation 12px, controls minimum 40–43px. Brand, headings and interaction states remain clear without giant marketing cards.

## Route audit
- **Public landing `/`**: smaller editorial headline, compact nav, balanced site mockup, distinct CTA, consistent cards/footer; existing CTA route behavior preserved.
- **Login `/login`**: narrower and readable form, consistent brand story, high-contrast logos on dark story panel, Google and other methods untouched.
- **Signup `/signup`**: same auth system, compact form with existing field requirements.
- **Auth `/auth/phone`, `/auth/verify`, `/auth/error`**: unified status cards, safe focus and reduced visual excess. `/auth/continue` remains a redirect-only route.
- **Privacy and Terms**: consistent legal reading space and typography.
- **Dashboard `/dashboard`**: compact command hero, 4 color-coded KPI tiles, 3 non-redundant quick links (Ideation, Accounts, Analytics), dense content/calendar/activity panels. The Plan Studio link now leads directly to the canonical `/ideation-studio` route.
- **Create / Library**: compact content controls, framed media cards, no hidden cropping or changes to publication actions.
- **Calendar**: compact monthly grid, readable dark controls, status contrast and responsive single-column detail layout.
- **Accounts / Brands**: dark branded workspaces with higher-contrast descriptive text, stronger card borders and less overbuilt gradients.
- **Analytics**: compact 4-column key metrics (2 on mobile), tighter hero, denser tables/panels, existing provider-data availability notices preserved.
- **Agents / Plans / Settings**: reduced header, typography, card radii, button sizes, space and shadows; subscription/payment controls remain staging-only.
- **Publishing Recovery / Certification / Visibility**: shared dashboard frame and compact controls, preserving explicit uncertain-delivery labels.
- **Brand detail pages**: inherit shared dashboard topbar/nav/background, focus and spacing tokens; individual brand tools preserve specialized functions.
- **Ideation Studio**: separate full-screen space retained, compact sticky toolbar, less bulky control chrome; existing canvas interactions and storage unaffected.

### Responsive & interaction policy
- Narrow sidebar: 206px desktop, existing mobile menu preserved; top bar: 58px.
- Desktop panels: max 1360–1390px, predictable gutter. On screens narrower than 740px, metrics become two columns, dashboard quick links one column, and calendar details stack. At <400px, content cards form one column.
- Use only short introduction/hover movement; respect `prefers-reduced-motion` for auth, public, SaaS and Ideation Studio, never force scroll-smoothing.
- Color is reinforced by labels, text, links and icons. Link focus remains obvious with orange outlines.

## Testing and launch limits
A new `src/lib/saas/premium-design.test.ts` contract checks root stylesheet order, App Router coverage, public/auth/dashboard/Ideation selectors, navigation, responsive and reduced-motion safeguards, and form-action preservation.
Repository CI validates tests, Next.js TypeScript and lint. Preview deployment is not production approval. Authenticated cross-device screenshots and browser interaction runs by actual test users are required before claiming every visual layout has been certified. Leave the public production domain unchanged pending a separate release decision.

## Authenticated desktop browser review and targeted fix (13 November 2026)
A saved, authorized TinyFish Browser Context Profile successfully opened **BrandMind itself**, rather than the Vercel SSO gate. This was a read-only inspection, with no publishing, scheduling, billing, deleting or settings changes.

**Routes verified with visible UI (desktop):** /, /login, /dashboard, /dashboard/analytics, /dashboard/calendar, /dashboard/social-accounts, /dashboard/content, /dashboard/plans, /dashboard/settings, /ideation-studio. The Analytics page displayed its truthful "provider metrics temporarily unavailable" notice while still showing workspace content and publishing counts. Clicking **Back to BrandMind** in Ideation Studio successfully returned to the dashboard. No major desktop overlaps, lost navigation or clipped content were observed.

**Improvement implemented from the inspection:** The Studio's extensive row of Favorites, Status, Fields, Priority and next/previous controls was crowded. Advanced filtering is now behind an accessible expanding **Filters** control (shows **Active** if a filter is applied); the result count and previous/next buttons remain visible. Clearing the filters resets only the local filter state. On narrow screens the filter menu becomes a full-width stacked group, bounded by viewport width. Card data and cloud saving functions remain unchanged.

**Observations not silently changed:** At least one Content Library card uses a brand/workspace name rather than a descriptive post title; this may be correct underlying content and must be checked with the owner before rewriting. The browser agent mentioned a sidebar label "Chrome" in Settings, but the actual dashboard navigation source does not define that label; further reproduction is needed before attempting to rename it.

**Limitations:** Browser automation used a standard desktop viewport; no mobile device-size emulation was available in that browser run. Login form submission, new-user authentication, provider metrics syncing and publishing were not performed. The authenticated QA therefore supports **desktop navigational health**, not full cross-device or production readiness. Public production remains unchanged pending release approval.

## Screenshot-driven compact/light theme correction (13 November 2026, 12:57 EAT)

Screenshots supplied by the owner (1365×674 laptop viewport) showed:
- **Unreadable white sidebar in Studio Light.** Root cause: legacy `globals.css` selectors `.bm-app[data-theme="pearl"] aside` and `[class*="text-white"]` overrode the later dark sidebar and forced low-contrast foreground/background combinations.
- **Oversized home dashboard:** spacious header/hero, KPI cards, redundant artwork blank space in recent post previews, excessive blank chart space when no activity.
- **Overgrown Calendar:** tall four-KPI row, 42 cells rendered every month irrespective of actual needed week count, large day boxes and controls.
- **Horizontal scrolling**, despite laptop width. Content grids and nested shell must use zero-min-width and clipped *horizontal* overflow without disrupting vertical scroll or sticky navigation.

Implemented:
1. `brandmind-studio-premium.css` final overrides explicitly scope `pearl` fixes to `aside.bm-sidebar` and `header.bm-topbar.sticky` at higher specificity than older theme rules. Sidebar: fixed 194px, navy #142B44, readable #DCEAF5 labels, orange #F4A64D active link with navy #162B43 text. Workspaces and connected accounts remain visible. Top bar: 52px white background, readable dark text and compact brand navy Create CTA.
2. Simplified the appearance switch to two supported choices, **Studio Light** and **Studio Dark**, with legacy experimental themes migrated to Light. Other theme implementations are not altered by the stronger pearl rules.
3. Home hero reduced to ~92px, four KPI cards ~63px, navigation shortcuts ~51px; recent post cards use a two-column text-first layout, no oversized decorative placeholder. When recent publishing activity is zero, show a concise truthful empty state instead of 150px of empty chart.
4. Calendar KPI cards ~65px and day cells ~51px desktop (~43px narrow); the grid uses `ceil((weekday offset + month length)/7)*7` cells, removing an unneeded sixth week in shorter months. Compact month controls and daily agenda remain functional. No scheduling or drag behavior changed.
5. Overflow safety on the application viewport and min-width-zero grid children, while preserving vertical scrolling, keyboard controls and responsive stacks.
6. Existing live provider data, auth, scheduling, publishing and brand structures are unaffected.
7. Regression checks verify exact selectors, 2-column post list, content/chart empty states, month-grid computation, supported themes, and text contrast. Sampled ratios include navy on orange 7.13:1 and sidebar light text on dark navy 11.74:1. This is not a full manual accessibility certification.

**Release status:** Preview-only changes. Sign-in, mobile browser widths and cross-device screenshots require final authenticated UI testing; public production remains unchanged until approved.

## Production-only main-branch consolidation (13 November 2026)

Owner requested a single production workflow using the `main` branch and no ongoing preview deployments.

All major functional screens now share the compact, high-contrast component system, not just Home and Calendar:
- **Library:** concise search/filter row, white content cards, readable captions, compact status chips and a clear Create action.
- **Accounts:** navy section header, compact connection cards, larger actual contrast between account name and status, smaller add-account action.
- **Brands:** navy identity panel and concise two-column brand editor, responsive single-column forms, readable input fields.
- **Create:** compact editorial composer panels, dark-on-white form labels and controls, no change to media validation or publishing actions.
- **Analytics:** reduced hero and metric heights; correct provider-unavailable warnings retained.
- **Publishing Recovery, Certification and Visibility:** compact review cards, clear verification status and controls; no automatic retries.
- **Plans:** condensed subscription cards; payment collection remains disabled pending provider approval.
- **Settings:** smaller security and navigation cards; existing MFA enrollment preserved.
- **AI Agents:** smaller compatibility and workflow cards, corrected developer-token warning to state that deployed shortcuts are disabled.
- **Ideation Studio, public site, login and signup:** inherit the existing compact design layer and reduced-motion support.
- **Sidebar, topbar and mobile drawer:** explicit readable light-theme overrides and clear active states from the screenshot-driven corrections.

The design is controlled through `src/app/brandmind-studio-premium.css`, imported last in the app root. Privacy and authorization logic are unchanged by this design-only consolidation. BrandMind production deployment should follow `main` exclusively; disable Vercel preview deployments for its project. Merging into `main` does not by itself prove that Vercel has completed a successful production deployment, particularly if the team's daily deployment quota has been exhausted. Verify the production alias separately and report exact status.
