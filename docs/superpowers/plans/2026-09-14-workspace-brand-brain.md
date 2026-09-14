# Workspace + Brand Brain Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans (recommended) to implement this plan task-by-task.

**Goal:** Establish the multi-tenant workspace and Brand Brain data foundation that every future content, social-account, publishing, campaign, and analytics feature will use.

**Architecture:** BrandMind uses a user-owned workspace containing one or more brands. Brand profile fields hold approved structured brand identity, while brand knowledge and assets provide extensible evidence for future AI grounding. Row Level Security is membership-based so browser clients can safely work with only authorized workspace data.

**Tech Stack:** Next.js 16.3.5, TypeScript, Supabase Postgres/Auth, `@supabase/ssr`, Vitest.

**Spec:** `docs/superpowers/specs/brandmind-architecture.md`

## Global Constraints

- Multi-brand architecture; never hard-code one organization.
- RLS enabled on every exposed public table.
- Browser code must never receive a Supabase service-role key.
- Brand Brain data must distinguish approved knowledge from unapproved material.
- OAuth secrets/tokens are not stored in browser-accessible tables.
- Keep implementation incremental and test each vertical slice.

---

### Task 1: Persist the workspace/brand schema

**Files:**
- Create: `supabase/migrations/20260914120000_create_brandmind_workspace_and_brand_brain.sql`

- [ ] Write the migration.
- [ ] Apply it to the Supabase project.
- [ ] Verify the six core tables exist.
- [ ] Commit the migration.

### Task 2: Add typed Brand Brain domain interfaces

**Files:**
- Create: `src/lib/brand/brand-domain.ts`
- Test: `src/lib/brand/brand-domain.test.ts`

- [ ] Write failing tests.
- [ ] Implement the minimal domain helpers.
- [ ] Run `npm test`.
- [ ] Run `npm run lint`.

### Task 3: Add workspace creation and membership bootstrap

**Files:**
- Create: `src/lib/workspaces/workspace-service.ts`
- Test: `src/lib/workspaces/workspace-service.test.ts`

- [ ] Define the authenticated workspace-creation contract.
- [ ] Create the workspace and owner membership atomically through the application service.
- [ ] Verify unauthorized access is rejected by RLS.
- [ ] Run tests and production build.

### Task 4: Expose the first Brand Brain setup experience

**Files:**
- Modify: `src/app/dashboard/page.tsx`
- Create: `src/app/dashboard/brands/page.tsx`
- Create: `src/app/dashboard/brands/actions.ts`

- [ ] Show the user's workspaces and brands.
- [ ] Allow creation of a workspace and first brand.
- [ ] Capture the first structured Brand Profile.
- [ ] Verify the new brand persists after refresh.

### Task 5: Verify the vertical slice

- [ ] `npm test`
- [ ] `npm run lint`
- [ ] `npm run build`
- [ ] Sign in through the browser.
- [ ] Create a workspace.
- [ ] Create a brand.
- [ ] Refresh and verify persistence.
