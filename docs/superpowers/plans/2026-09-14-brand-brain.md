# Brand Brain Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a usable Brand Brain workspace that unifies each brand's profile, identity, approved knowledge, and future-ready context while preserving multi-brand authorization.

**Architecture:** Extend the existing Next.js App Router and Supabase model without replacing authentication or brand creation. Add a brand-scoped overview, knowledge records with provenance/review state, and a deterministic approved-only context service. Keep website crawling, AI providers, embeddings, publishing, and analytics outside this milestone.

**Tech Stack:** Next.js 16 App Router, TypeScript, Tailwind CSS, Supabase, Vitest.

**Spec:** `docs/superpowers/specs/2026-09-14-brand-brain-design.md`

## Global Constraints

- Preserve existing authentication, workspace, brand creation, and brand identity behavior.
- Scope every Brand Brain read/write through the existing user → workspace → brand relationship and Supabase RLS.
- Only approved knowledge may enter the future AI context contract.
- Do not expose secrets or OAuth credentials to browser code.
- Support multiple brands; never assume the first brand is the only brand.
- Use TDD and run tests, lint, and build before production integration.

---

### Task 1: Brand Brain overview shell

**Files:**
- Create: `src/app/dashboard/brands/[brandId]/page.tsx`
- Create: `src/lib/brand/brand-brain-service.ts`
- Create: `src/lib/brand/brand-brain-service.test.ts`
- Modify: `src/app/dashboard/brands/page.tsx`

**Interfaces:**
- Consumes: existing `brands`, `workspaces`, `workspace_members`, `brand_identity` data and `createClient`.
- Produces: `getBrandBrainOverview(brandId)` returning the authorized brand plus profile/identity completeness metadata.

- [ ] **Step 1: Write failing tests** for authorized brand lookup and completeness calculation.
- [ ] **Step 2: Run `npm test -- --run src/lib/brand/brand-brain-service.test.ts`** and confirm the new tests fail before implementation.
- [ ] **Step 3: Implement the server-side overview service** using authenticated Supabase access and brand membership checks.
- [ ] **Step 4: Implement the brand-scoped overview page** with navigation to Profile and Identity and a Knowledge entry.
- [ ] **Step 5: Add an `Open Brand Brain` link from each brand card.**
- [ ] **Step 6: Run the focused test and then the full test suite.**
- [ ] **Step 7: Commit the task changes.**

### Task 2: Brand Profile management

**Files:**
- Create: `src/app/dashboard/brands/[brandId]/profile/page.tsx`
- Create: `src/app/dashboard/brands/[brandId]/profile/actions.ts`
- Create: `src/lib/brand/brand-profile-service.ts`
- Create: `src/lib/brand/brand-profile-service.test.ts`

**Interfaces:**
- Consumes: `getBrandBrainOverview`, existing `brands` columns, `validateBrandForm` patterns, and authenticated Supabase client.
- Produces: `getBrandProfile(brandId)` and `updateBrandProfile(brandId, input)` with the existing profile field vocabulary.

- [ ] **Step 1: Write failing validation/service tests** for loading, trimming, updating, and brand isolation.
- [ ] **Step 2: Run focused tests and confirm failure.**
- [ ] **Step 3: Implement the server service with authenticated membership checks and validated updates.**
- [ ] **Step 4: Implement the edit form with mission, vision, audience, positioning, tone, values, pillars, preferred vocabulary, and prohibited vocabulary.**
- [ ] **Step 5: Redirect back to the Brand Brain overview after a successful save.**
- [ ] **Step 6: Run focused tests and full tests.**
- [ ] **Step 7: Commit.**

### Task 3: Identity integration

**Files:**
- Modify: `src/app/dashboard/brands/[brandId]/identity/page.tsx`
- Modify: `src/app/dashboard/brands/[brandId]/identity/actions.ts`

**Interfaces:**
- Consumes: existing `getBrandIdentity`, `upsertBrandIdentity`, validation, and brand-scoped route.
- Produces: navigation back to Brand Brain and a consistent Brand Brain shell around identity editing.

- [ ] **Step 1: Add a regression test for identity access through a brand-scoped route/service.**
- [ ] **Step 2: Run the focused test and confirm baseline behavior.**
- [ ] **Step 3: Add Brand Brain navigation and identity completeness feedback without changing the existing persistence contract.**
- [ ] **Step 4: Run tests, lint, and build.**
- [ ] **Step 5: Commit.**

### Task 4: Knowledge schema and service

**Files:**
- Create: `supabase/migrations/20260914150000_create_brand_brain_knowledge.sql`
- Create: `src/lib/brand/brand-knowledge-validation.ts`
- Create: `src/lib/brand/brand-knowledge-validation.test.ts`
- Create: `src/lib/brand/brand-knowledge-service.ts`
- Create: `src/lib/brand/brand-knowledge-service.test.ts`

**Interfaces:**
- Consumes: `brands`, workspace membership authorization, authenticated Supabase client.
- Produces: knowledge records with `source_type` in `manual|website|document|asset|research`, `review_status` in `approved|pending|rejected`, title/content/source URL/metadata, and CRUD operations scoped to the brand.

- [ ] **Step 1: Write failing validation tests** for required content, allowed source types, allowed review states, and valid source URLs.
- [ ] **Step 2: Run focused tests and confirm failure.**
- [ ] **Step 3: Create the migration** with indexes, RLS, authenticated grants, and member-scoped policies.
- [ ] **Step 4: Implement validation and service operations.**
- [ ] **Step 5: Run tests against service mocks/unit boundaries and inspect the SQL for cross-brand authorization.**
- [ ] **Step 6: Commit.**

### Task 5: Knowledge review UI

**Files:**
- Create: `src/app/dashboard/brands/[brandId]/knowledge/page.tsx`
- Create: `src/app/dashboard/brands/[brandId]/knowledge/actions.ts`

**Interfaces:**
- Consumes: knowledge service CRUD and Brand Brain navigation.
- Produces: human-review workflow where manual knowledge can be created and records can be moved between pending/approved/rejected states.

- [ ] **Step 1: Add tests for review-state transitions and unauthorized brand IDs.**
- [ ] **Step 2: Run focused tests and confirm failure.**
- [ ] **Step 3: Implement server actions for create/update/review.**
- [ ] **Step 4: Implement the knowledge list, source metadata, review badges, and add/edit form.**
- [ ] **Step 5: Ensure rejected and pending records are visibly distinct from approved records.**
- [ ] **Step 6: Run tests, lint, and build.**
- [ ] **Step 7: Commit.**

### Task 6: Approved-only context builder

**Files:**
- Create: `src/lib/brand/brand-context.ts`
- Create: `src/lib/brand/brand-context.test.ts`

**Interfaces:**
- Consumes: authorized brand profile, identity, and knowledge service data.
- Produces: `BrandContext` containing brand profile, identity, and only approved knowledge with provenance metadata.

- [ ] **Step 1: Write failing tests** proving pending/rejected knowledge is excluded and approved knowledge is included with source metadata.
- [ ] **Step 2: Run focused tests and confirm failure.**
- [ ] **Step 3: Implement deterministic context assembly with stable ordering.**
- [ ] **Step 4: Run focused and full tests.**
- [ ] **Step 5: Commit.**

### Task 7: Security regression and repository hygiene

**Files:**
- Modify: `supabase/migrations/20260914120000_create_brandmind_workspace_and_brand_brain.sql` only if a confirmed RLS defect is found.
- Delete: accidental duplicate `BrandMind-Authentication/**` tree if present on branch.
- Create: `src/lib/brand/brand-brain-security.test.ts`

**Interfaces:**
- Consumes: all Brand Brain services.
- Produces: tests covering cross-brand access denial, unauthenticated access denial, and context filtering.

- [ ] **Step 1: Write failing isolation tests.**
- [ ] **Step 2: Run them and inspect failures.**
- [ ] **Step 3: Fix only confirmed authorization defects; do not weaken RLS.**
- [ ] **Step 4: Remove the duplicate authentication tree without changing the root auth implementation.**
- [ ] **Step 5: Run tests, lint, and build.**
- [ ] **Step 6: Commit.**

### Task 8: Final verification and production integration

**Files:**
- Modify only files required by verification fixes.

- [ ] **Step 1: Run `npm test`.**
- [ ] **Step 2: Run `npm run lint`.**
- [ ] **Step 3: Run `npm run build`.**
- [ ] **Step 4: Review the complete diff against the approved spec.**
- [ ] **Step 5: Push the feature branch and open a pull request to `main`.**
- [ ] **Step 6: Do not merge or alter production deployment configuration without explicit confirmation at the final integration gate.**

---

## Self-review checklist

- [ ] Every approved design layer has a concrete task.
- [ ] No task silently implements website crawling, AI providers, embeddings, publishing, campaigns, or analytics.
- [ ] Profile and identity remain authoritative records.
- [ ] Knowledge provenance and review state are explicit.
- [ ] Only approved knowledge enters `BrandContext`.
- [ ] Multi-brand isolation is tested and enforced.
- [ ] Authentication remains unchanged.
- [ ] Tests, lint, and build are required before integration.
