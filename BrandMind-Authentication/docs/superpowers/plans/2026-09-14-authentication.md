# Authentication Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add secure email/password authentication, email confirmation, persistent SSR sessions, protected dashboard access, and logout to BrandMind.

**Architecture:** Supabase Auth is the identity provider. `@supabase/ssr` provides request-aware browser/server clients and a Next.js `proxy.ts` refresh layer. Authentication actions run on the server; protected application routes verify the authenticated JWT with `auth.getClaims()`.

**Tech Stack:** Next.js 16 App Router, TypeScript, React, Supabase Auth, `@supabase/supabase-js`, `@supabase/ssr`, Vitest.

**Spec:** `docs/superpowers/specs/brandmind-architecture.md`

## Global Constraints

- Use the existing Next.js App Router project and existing Supabase clients.
- Keep `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `.env.local`; never expose a Supabase secret key.
- Use `@supabase/ssr`; do not introduce deprecated `auth-helpers-nextjs`.
- Use `auth.getClaims()` for server-side authentication checks.
- Keep `/dashboard` protected while allowing `/`, `/login`, `/signup`, and `/auth/*` to remain reachable.
- Do not replace unrelated existing application files.

---

### Task 1: Authentication utilities and tests

**Files:**
- Create: `src/lib/auth/auth-errors.ts`
- Test: `src/lib/auth/auth-errors.test.ts`

**Interfaces:**
- Produces `getAuthErrorMessage(error: unknown): string`, a safe user-facing authentication message.

- [ ] **Step 1: Write the failing test**
```ts
import { describe, expect, it } from 'vitest'
import { getAuthErrorMessage } from './auth-errors'

describe('getAuthErrorMessage', () => {
  it('returns a useful message for an Error', () => {
    expect(getAuthErrorMessage(new Error('Invalid login credentials'))).toBe(
      'Invalid login credentials',
    )
  })

  it('returns a safe fallback for an unknown error', () => {
    expect(getAuthErrorMessage({ unexpected: true })).toBe(
      'Authentication failed. Please try again.',
    )
  })
})
```

- [ ] **Step 2: Run test to verify it fails**
Run: `npm test -- src/lib/auth/auth-errors.test.ts`
Expected: FAIL because `auth-errors.ts` does not exist.

- [ ] **Step 3: Write minimal implementation**
```ts
export function getAuthErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message
  }

  return 'Authentication failed. Please try again.'
}
```

- [ ] **Step 4: Run test to verify it passes**
Run: `npm test -- src/lib/auth/auth-errors.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**
```bash
git add src/lib/auth/auth-errors.ts src/lib/auth/auth-errors.test.ts
git commit -m "test: add authentication error utility"
```

### Task 2: Supabase session refresh and protected-route proxy

**Files:**
- Create: `src/lib/supabase/proxy.ts`
- Create: `proxy.ts`

**Interfaces:**
- Produces `updateSession(request: NextRequest): Promise<NextResponse>`.
- `proxy.ts` exports `proxy(request: NextRequest)` and a matcher.

- [ ] **Step 1: Write the implementation**
Use a request-scoped `createServerClient`, synchronize cookies in both request and response, apply Supabase cache headers, call `supabase.auth.getClaims()`, and redirect unauthenticated requests whose pathname starts with `/dashboard` to `/login`.

- [ ] **Step 2: Run lint**
Run: `npm run lint`
Expected: PASS with no ESLint errors.

- [ ] **Step 3: Run the existing tests**
Run: `npm test`
Expected: all tests PASS.

- [ ] **Step 4: Commit**
```bash
git add src/lib/supabase/proxy.ts proxy.ts
git commit -m "feat: add Supabase auth session proxy"
```

### Task 3: Login, signup, confirmation, and logout server actions

**Files:**
- Create: `src/app/login/actions.ts`
- Create: `src/app/auth/confirm/route.ts`
- Create: `src/app/auth/signout/route.ts`

**Interfaces:**
- `login(formData: FormData): Promise<never>`
- `signup(formData: FormData): Promise<never>`
- `GET(request: NextRequest): Promise<NextResponse>`
- `POST(request: NextRequest): Promise<NextResponse>`

- [ ] **Step 1: Write the server actions**
`login` validates email/password presence, calls `signInWithPassword`, and redirects to `/dashboard` on success. `signup` validates email/password, calls `signUp`, and redirects to `/login?message=check-email` on success. Errors redirect to `/login?error=...`.

- [ ] **Step 2: Write email confirmation**
Read `token_hash` and `type` from the request, call `verifyOtp`, remove auth parameters from the redirect, and send successful confirmation to `/dashboard`; failures go to `/auth/error`.

- [ ] **Step 3: Write logout**
Create a server Supabase client, call `auth.signOut()`, and redirect to `/login`.

- [ ] **Step 4: Run lint**
Run: `npm run lint`
Expected: PASS.

- [ ] **Step 5: Commit**
```bash
git add src/app/login/actions.ts src/app/auth/confirm/route.ts src/app/auth/signout/route.ts
git commit -m "feat: add email authentication actions"
```

### Task 4: Authentication UI

**Files:**
- Create: `src/app/login/page.tsx`
- Create: `src/app/signup/page.tsx`
- Create: `src/app/auth/error/page.tsx`

**Interfaces:**
- Login and signup pages expose accessible forms using server actions.
- Error page provides a safe recovery path to login.

- [ ] **Step 1: Build login page**
Include email/password fields, login submit button, signup link, confirmation-message handling, and error-message handling from query parameters.

- [ ] **Step 2: Build signup page**
Include email/password/confirm-password fields and submit through the signup server action. Client-side confirmation mismatch should prevent submission.

- [ ] **Step 3: Build authentication error page**
Show a concise error state with a link back to login.

- [ ] **Step 4: Run lint**
Run: `npm run lint`
Expected: PASS.

- [ ] **Step 5: Commit**
```bash
git add src/app/login/page.tsx src/app/signup/page.tsx src/app/auth/error/page.tsx
git commit -m "feat: add BrandMind authentication screens"
```

### Task 5: Protected dashboard

**Files:**
- Create: `src/app/dashboard/page.tsx`

**Interfaces:**
- Produces a server-rendered protected dashboard that displays the verified authenticated user's email.

- [ ] **Step 1: Write the dashboard**
Create a server component, call `createClient()`, call `auth.getClaims()`, redirect to `/login` if claims are absent, and render the dashboard shell with the authenticated email and a POST logout form.

- [ ] **Step 2: Run the test suite**
Run: `npm test`
Expected: all tests PASS.

- [ ] **Step 3: Run lint**
Run: `npm run lint`
Expected: PASS.

- [ ] **Step 4: Run production build**
Run: `npm run build`
Expected: successful Next.js production build.

- [ ] **Step 5: Commit**
```bash
git add src/app/dashboard/page.tsx
git commit -m "feat: protect BrandMind dashboard"
```

### Task 6: Final verification and Supabase email configuration

**Files:**
- Modify: Supabase project Auth email template configuration, outside the repository.

- [ ] **Step 1: Run all tests**
Run: `npm test`
Expected: all tests PASS.

- [ ] **Step 2: Run lint**
Run: `npm run lint`
Expected: PASS.

- [ ] **Step 3: Run production build**
Run: `npm run build`
Expected: successful build.

- [ ] **Step 4: Configure confirmation email**
In the Supabase Auth email templates, configure the Confirm signup template so the confirmation URL targets:
`{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`

- [ ] **Step 5: Verify the browser flow**
Run: `npm run dev`
Expected manual verification:
1. `/dashboard` redirects to `/login` while signed out.
2. Signup sends a confirmation email.
3. Confirmation establishes the session and opens `/dashboard`.
4. Login opens `/dashboard`.
5. Logout returns to `/login`.
6. Returning directly to `/dashboard` while signed out redirects to `/login`.

- [ ] **Step 6: Commit verification metadata if applicable**
```bash
git status
```
Expected: only intended authentication changes remain.
