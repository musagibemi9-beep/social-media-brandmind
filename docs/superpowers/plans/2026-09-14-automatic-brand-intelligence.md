# Automatic Brand Intelligence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Connect Website Intelligence directly to AI Brand Brain review so a website scan produces a pending AI analysis without manual copy/paste.

**Architecture:** Website discovery remains the source extractor. A server-side analysis endpoint builds a bounded source package from the latest discovery run, sends it to the existing Gemini Brand Brain analyzer, and persists the result as pending. The review page loads the pending result and keeps approval as the only path into trusted Brand Brain context.

**Tech Stack:** Next.js 16 App Router, TypeScript, Supabase, existing Gemini provider.

**Spec:** `docs/superpowers/specs/2026-09-14-website-social-intelligence-design.md`

## Global Constraints

- Website discovery remains public, same-host, bounded crawling.
- AI analysis input is capped at 30,000 characters.
- AI results remain pending until explicit user review.
- Only approved Brand Brain data is consumed downstream.
- Crawling and AI provider calls remain server-side.
- Production/source-of-truth changes go directly to `main`.

### Task 1: Build bounded discovery-to-AI bridge

**Files:**
- Modify: `src/lib/brand/brand-discovery-service.ts`
- Create: `src/app/api/brand-brain/analyze-discovery/route.ts`

**Interfaces:**
- `getDiscoveryAnalysisMaterial(brandId: string, runId?: string): Promise<{ runId: string; sourceMaterial: string }>`
- POST `/api/brand-brain/analyze-discovery` accepts `{ brandId: string; runId?: string }` and returns the saved pending analysis.

- [ ] Add a server-side material builder that combines latest page discoveries, related names, and social profiles into a bounded 30,000-character source package.
- [ ] Add authenticated API orchestration using the existing analyzer and persistence services.
- [ ] Return safe errors without exposing raw provider or database details.

### Task 2: Load pending analysis automatically

**Files:**
- Modify: `src/lib/brand/brand-brain-persistence.ts`
- Modify: `src/app/api/brand-brain/review/route.ts`

**Interfaces:**
- `getLatestBrandBrainAnalysis(brandId: string): Promise<PendingBrandBrain | null>`
- GET `/api/brand-brain/review?brandId=...` returns the newest pending analysis when `analysisId` is omitted.

- [ ] Query the newest pending analysis for the authorized brand.
- [ ] Preserve the existing analysisId-specific GET behavior.
- [ ] Return 404-style JSON when no pending analysis exists.

### Task 3: Make Brand Brain setup automatic

**Files:**
- Modify: `src/app/dashboard/brands/[brandId]/brain-setup/page.tsx`
- Modify: `src/app/dashboard/brands/[brandId]/intelligence/actions.ts`

**Interfaces:**
- Website scan redirects to `/brain-setup?auto=1`.
- Brain setup automatically requests analysis for the latest discovery run when `auto=1`, then loads the saved pending result into the existing review component.

- [ ] Replace the paste-first experience with automatic loading of the pending analysis.
- [ ] Trigger discovery-to-AI analysis automatically after a website scan.
- [ ] Keep manual source analysis available as an explicit fallback.
- [ ] Preserve the existing review/edit/approve workflow.

### Task 4: Production verification

**Files:**
- Review all changed files.

- [ ] Verify the crawler remains server-only.
- [ ] Verify analysis remains pending until review.
- [ ] Verify approved data remains the only Brand Context input.
- [ ] Run tests/lint/build through the production deployment.
- [ ] Confirm the deployment completes successfully on `main`.
