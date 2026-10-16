# BrandMind Full UI Modernization — Implementation Contract

Status: active work on `feat/brandmind-full-ui`. This document is a plan and does not change production.

## Objective
Modernize the entire existing BrandMind application into a coherent, responsive social publishing and intelligence operating system while preserving working product behavior, server routes, schemas, provider integrations, scheduled publishing, and tenant boundaries.

## Required application areas
- Home: workspace-level publishing health, upcoming schedule, recent content, useful analytics.
- Intelligence: goal assessment, research availability, evidence, knowledge gaps, clarification, decision outcomes, and transparent reasoning method.
- Brands: brand portfolio and each brand's identity, audience, voice, pillars, and approved knowledge.
- Brand Brain: approved knowledge and brand identity as the trusted source of brand context.
- Create: existing content studio and multi-platform composer; generated copy remains editable.
- Library: searchable drafts, published items, and media.
- Calendar: month/week/agenda scheduling with per-target status.
- Accounts: provider connections and individual destination selection (including individual Facebook pages).
- Analytics: only metrics actually supplied by integrations; distinguish estimated, missing, and verified metrics.
- Campaigns: campaign setup, trackable links, discount codes, verified conversions, and attributable revenue when evidence exists.
- Settings: workspace/team, user preferences, and subscription/account settings.

## Intelligence invariants
- Preserve `/api/ai/decision`, `runDecisionCycle`, `getReasoningBackend`, `getResearchBackend`, and the current response types unless a compatibility-preserving migration is explicitly tested.
- Never claim a live research query ran unless results were actually retrieved.
- Display source title, destination URL, snippet, and retrieval time; external evidence is untrusted data.
- Clearly distinguish `needs_clarification`, `ready_for_action`, `stopped`, `research_unavailable`, and `research_limit_reached`.
- Clearly label built-in rule reasoning versus hosted free-tier reasoning.
- Keep the free-first opt-in behavior. An API key alone must not trigger a potentially billable service.
- Research results do not silently become approved Brand Brain knowledge. Approval is explicit.
- Intelligence assessment does not publish content, change accounts, or perform external actions.
- Keep the user's manual workflow first-class; AI must not silently overwrite content.

## Official brand asset
Use the user-provided official BrandMind image from the Library, `brand mind.png`, as the source of truth. Do not generate a replacement logo or substitute a generic sparkle mark. Prepare appropriate app/icon and wordmark usages from the supplied asset; preserve the original master file and do not redraw the logo.

## Design system
- Responsive shell with clear workspace and brand context.
- Consistent typography, spacing, cards, forms, status badges, dialogs, notifications, empty/loading/error states, and keyboard focus.
- Modern, restrained visual hierarchy; high readability and accessible contrast.
- Use the official logo in app navigation and authentication/marketing surfaces.
- Reuse existing components and design tokens where practical; avoid a rewrite of stable publishing logic.

## Safe implementation order
1. Inventory all current routes, components, APIs, database tables, and provider-specific behaviors.
2. Map every existing interaction to its current route/service and record its compatibility contract.
3. Integrate the official supplied logo and establish shared UI primitives.
4. Modernize the shell and navigation.
5. Modernize Intelligence and Brand Brain without changing decision/research semantics.
6. Complete Home, Create, Library, Calendar, Accounts, Analytics, Campaigns, Brands, and Settings.
7. Add regression tests for key interactions and API contracts; run tests, type-check, lint, and production build.
8. Review the security PRs and migration history independently before any merge or production deployment.

## Release rules
- Work on feature branches and PRs.
- Do not change the live database or production environment as a side effect of UI work.
- Do not merge unverified tenant-security or schema changes.
- Do not claim an interface is complete until the routes, real data states, loading/error states, and primary interactions are checked.
- Production release remains main-only and requires verified checks.
