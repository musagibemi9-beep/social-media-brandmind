# Brand Creation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans (recommended) to implement this plan task-by-task.

**Goal:** Give an authenticated BrandMind user a working multi-brand workspace and first-brand creation flow.

**Architecture:** The dashboard loads the authenticated user's workspaces and brands from Supabase. A server action creates the workspace and owner membership, then creates a brand with the structured Brand Profile. RLS remains the authorization boundary.

**Tech Stack:** Next.js 16.3.5, TypeScript, Supabase, `@supabase/ssr`, Vitest.

**Spec:** `docs/superpowers/specs/brandmind-architecture.md`

## Global Constraints

- Multi-brand from the first screen.
- Server-side writes use the authenticated Supabase session.
- No service-role key in browser code.
- RLS remains authoritative.
- Do not hard-code a specific organization or brand.

---

### Task 1: Add brand creation domain validation

**Files:**
- Create: `src/lib/brand/brand-validation.ts`
- Test: `src/lib/brand/brand-validation.test.ts`

- [ ] Write failing validation tests.
- [ ] Implement validation.
- [ ] Run `npm test`.

### Task 2: Add workspace and brand server service

**Files:**
- Create: `src/lib/workspaces/workspace-service.ts`
- Test: `src/lib/workspaces/workspace-service.test.ts`

- [ ] Define authenticated workspace/brand creation contracts.
- [ ] Implement database writes through the server Supabase client.
- [ ] Preserve RLS authorization.
- [ ] Run tests and lint.

### Task 3: Build brand creation action

**Files:**
- Create: `src/app/dashboard/brands/actions.ts`

- [ ] Validate form input.
- [ ] Create or reuse the user's workspace.
- [ ] Create the brand.
- [ ] Revalidate dashboard routes.
- [ ] Return safe errors.

### Task 4: Build the brands interface

**Files:**
- Create: `src/app/dashboard/brands/page.tsx`
- Modify: `src/app/dashboard/page.tsx`

- [ ] Display existing brands.
- [ ] Provide a create-brand form.
- [ ] Capture core Brand Profile fields.
- [ ] Link dashboard to the brands area.
- [ ] Verify persistence in browser.

### Task 5: Verify

- [ ] `npm test`
- [ ] `npm run lint`
- [ ] `npm run build`
- [ ] Sign in.
- [ ] Create a workspace/brand.
- [ ] Refresh.
- [ ] Verify the brand remains available.
