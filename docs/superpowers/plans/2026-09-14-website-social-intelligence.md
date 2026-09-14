# Website & Social Intelligence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a production-safe BrandMind scanner that crawls a brand website, discovers related names and public social profiles, and presents reviewable evidence inside Brand Brain.

**Architecture:** A server-side crawler creates a discovery run, walks a bounded internal-link queue, extracts useful page signals, and persists findings. The UI reads the run and findings and lets the user approve useful discoveries into existing Brand Knowledge; unapproved findings never enter `buildBrandContext`.

**Tech Stack:** Next.js 16 App Router, TypeScript, Supabase, server actions, native `fetch`, HTML parsing with lightweight string/DOM-free extraction helpers.

**Spec:** `docs/superpowers/specs/2026-09-14-website-social-intelligence-design.md`

## Global Constraints

- Controlled Deep mode scans at most 20 pages per run.
- Full Website mode scans at most 100 pages per run.
- Crawl only public HTTP(S) pages on the supplied hostname.
- Do not bypass authentication, robots restrictions, or private social content.
- All discoveries begin as `pending`.
- Only approved Brand Knowledge is consumed by Brand Context.
- Server-side only for crawling and external fetching.

---

### Task 1: Discovery storage

**Files:**
- Create: `supabase/migrations/20260914160000_create_brand_discovery.sql`

**Interfaces:**
- Produces tables `brand_discovery_runs` and `brand_discovery_findings` used by the crawler and UI.

- [ ] **Step 1: Create run table with mode/status/counters.**

```sql
create table public.brand_discovery_runs (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  root_url text not null,
  crawl_mode text not null check (crawl_mode in ('controlled','full')),
  status text not null default 'running' check (status in ('running','completed','failed')),
  pages_scanned integer not null default 0,
  findings_count integer not null default 0,
  error_summary text,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
```

- [ ] **Step 2: Create findings table and indexes.**

```sql
create table public.brand_discovery_findings (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.brand_discovery_runs(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  finding_type text not null check (finding_type in ('page','related_name','social_profile')),
  title text,
  content text not null,
  source_url text not null,
  confidence text not null default 'medium' check (confidence in ('high','medium','low')),
  review_status text not null default 'pending' check (review_status in ('approved','pending','rejected')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index brand_discovery_runs_brand_idx on public.brand_discovery_runs(brand_id, created_at desc);
create index brand_discovery_findings_run_idx on public.brand_discovery_findings(run_id, finding_type);
create index brand_discovery_findings_brand_idx on public.brand_discovery_findings(brand_id, review_status);
```

- [ ] **Step 3: Add RLS and workspace-membership policies matching Brand Knowledge.**

- [ ] **Step 4: Commit migration.**

```bash
git add supabase/migrations/20260914160000_create_brand_discovery.sql
git commit -m "feat: add brand discovery storage"
```

---

### Task 2: Crawl and extraction primitives

**Files:**
- Create: `src/lib/brand/brand-discovery.ts`
- Create: `src/lib/brand/brand-discovery.test.ts`

**Interfaces:**
- `normalizeCrawlUrl(value: string): URL`
- `isCrawlableUrl(url: URL, root: URL): boolean`
- `prioritizeUrl(url: URL): number`
- `extractPageSignals(html: string, pageUrl: string): PageSignals`
- `extractSocialProfiles(urls: string[]): SocialProfile[]`
- `extractRelatedNames(title: string, headings: string[], metadata: Record<string,string>): string[]`

- [ ] **Step 1: Write failing tests for URL normalization and same-host filtering.**
- [ ] **Step 2: Write failing tests for priority paths and social URL recognition.**
- [ ] **Step 3: Write failing tests for metadata/headings extraction and related-name de-duplication.**
- [ ] **Step 4: Implement the pure helpers with bounded text extraction.**
- [ ] **Step 5: Run focused tests.**

```bash
npm test -- src/lib/brand/brand-discovery.test.ts
```

- [ ] **Step 6: Commit.**

```bash
git add src/lib/brand/brand-discovery.ts src/lib/brand/brand-discovery.test.ts
git commit -m "feat: add brand discovery extraction"
```

---

### Task 3: Discovery service

**Files:**
- Create: `src/lib/brand/brand-discovery-service.ts`
- Create: `src/lib/brand/brand-discovery-service.test.ts`

**Interfaces:**
- `startBrandDiscovery(brandId: string, mode: 'controlled' | 'full'): Promise<{runId: string}>`
- `getLatestBrandDiscovery(brandId: string): Promise<DiscoveryRun | null>`
- `listBrandDiscoveryFindings(brandId: string, runId?: string): Promise<DiscoveryFinding[]>`
- `setDiscoveryFindingReviewStatus(brandId: string, findingId: string, status: ReviewStatus): Promise<void>`
- `approveDiscoveryFindingIntoKnowledge(brandId: string, findingId: string): Promise<void>`

- [ ] **Step 1: Write failing tests for authenticated brand access and run creation.**
- [ ] **Step 2: Implement run creation and ownership through Supabase RLS.**
- [ ] **Step 3: Implement the crawl queue with page limits of 20/100, same-host filtering, duplicate suppression, and priority ordering.**
- [ ] **Step 4: Persist page, related-name, and social findings as pending.**
- [ ] **Step 5: Implement review-state changes.**
- [ ] **Step 6: Implement approval by creating an existing `brand_knowledge` record with `source_type = 'website'`, then mark the discovery finding approved.**
- [ ] **Step 7: Run focused tests and commit.**

```bash
npm test -- src/lib/brand/brand-discovery-service.test.ts
```

```bash
git add src/lib/brand/brand-discovery-service.ts src/lib/brand/brand-discovery-service.test.ts
git commit -m "feat: add website discovery service"
```

---

### Task 4: Brand Brain Website Intelligence UI

**Files:**
- Create: `src/app/dashboard/brands/[brandId]/intelligence/actions.ts`
- Create: `src/app/dashboard/brands/[brandId]/intelligence/page.tsx`

**Interfaces:**
- Server actions call the discovery service; page consumes latest run and findings.

- [ ] **Step 1: Add scan action with controlled/full mode.**
- [ ] **Step 2: Build the intelligence page with URL, mode selector, scan CTA, run status, page count, and findings count.**
- [ ] **Step 3: Render findings in three groups: Pages, Related Names, Social Profiles.**
- [ ] **Step 4: Add Approve, Pending, and Reject actions.**
- [ ] **Step 5: Add approve-to-knowledge action and show approval state.**
- [ ] **Step 6: Run lint and build.**

```bash
npm run lint
npm run build
```

- [ ] **Step 7: Commit.**

```bash
git add src/app/dashboard/brands/[brandId]/intelligence
git commit -m "feat: add website intelligence UI"
```

---

### Task 5: Brand Brain integration

**Files:**
- Modify: `src/app/dashboard/brands/[brandId]/page.tsx`
- Modify: `src/app/dashboard/brands/page.tsx`

**Interfaces:**
- Add navigation to Website Intelligence without changing existing Brand Context behavior.

- [ ] **Step 1: Add a Website Intelligence link to the Brand Brain overview.**
- [ ] **Step 2: Add a discovery shortcut to brand cards where appropriate.**
- [ ] **Step 3: Preserve existing success/error query banners on the brand portfolio page.**
- [ ] **Step 4: Run tests, lint, and build.**

```bash
npm test
npm run lint
npm run build
```

- [ ] **Step 5: Commit.**

```bash
git add src/app/dashboard/brands/[brandId]/page.tsx src/app/dashboard/brands/page.tsx
git commit -m "feat: integrate website intelligence into brand brain"
```

---

### Task 6: Verification and integration

**Files:**
- Review all feature files and migration.

- [ ] **Step 1: Verify no crawler code runs in the browser bundle.**
- [ ] **Step 2: Verify `buildBrandContext` still filters strictly to approved knowledge.**
- [ ] **Step 3: Run the full test suite.**
- [ ] **Step 4: Run lint.**
- [ ] **Step 5: Run production build.**
- [ ] **Step 6: Merge the verified feature branch into `main`.**
- [ ] **Step 7: Apply the discovery migration to the configured Supabase project.**
