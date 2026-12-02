# ARSTARCOM Admin Console Setup & Security Architecture

**Last updated:** 2026-11-30  
**Scope:** `/admin`, `/api/admin/**`, `src/lib/admin/platform-admin-policy.ts`, `src/lib/admin/platform-admin.ts`

---

## 1. Strict MFA & Authentication Gate (`AAL2`)

Access to `/admin` and all `/api/admin/**` APIs enforces **both** verified factor enrollment and an active `aal2` session:

1. **Authenticated Supabase Session:** Missing or invalid claims redirect `/admin` to `/auth/continue?next=%2Fadmin` and return `401` on `/api/admin/**`.
2. **Verified TOTP Factor (`MFA_ENROLLMENT_REQUIRED`):** Every platform admin (whether granted via `arstar_platform_admins` or bootstrap fallback) must have at least one verified MFA factor (`hasVerifiedFactor === true`). Without one, `/admin` redirects to `/dashboard/settings?view=security&mfaRequired=1` and `/api/admin/**` returns `403`.
3. **AAL2 Session Step-Up (`MFA_STEP_UP_REQUIRED`):** Even when a verified factor exists, the active session must have `aal === "aal2"`. Otherwise `/admin` redirects to `/auth/verify?next=%2Fadmin` and `/api/admin/**` returns `403`.

---

## 2. Bootstrap Admin Governance & Automatic Retirement

- Initial emergency bootstrap uses `ARSTAR_PLATFORM_ADMIN_EMAILS` / `ARSTAR_PLATFORM_ADMIN_USER_IDS`.
- **Automatic Retirement:** As soon as `arstar_platform_admins` contains at least 1 active database admin (`activeDbAdminCount > 0`), `evaluateAdminAccessPolicy` automatically denies `bootstrap_env` fallback (`BOOTSTRAP_RETIRED`), ensuring production access is strictly managed via audited database RBAC rows.
- Operators can also set `ARSTAR_BOOTSTRAP_DISABLE=true` to disable env bootstrap explicitly at any time.

---

## 3. Role-Based Access Control (RBAC)

| Role | Permissions |
| --- | --- |
| `super_admin` | All actions including `manage_admins` (grant/revoke platform admins) |
| `billing_admin` | `view_overview`, `view_workspaces`, `view_support`, `manage_billing`, `view_audit_logs` |
| `support_agent` | `view_overview`, `view_workspaces`, `view_support`, `manage_support` |
| `security_auditor` | `view_overview`, `view_workspaces`, `view_support`, `manage_security_restrictions`, `view_audit_logs` |
| `read_only_admin` | `view_overview`, `view_workspaces`, `view_support`, `view_audit_logs` |

All mutations require `{ reason: string (>= 3 chars), confirmed: true }`, run through PostgreSQL atomic transaction RPCs (`arstar_admin_*_tx`), and append immutable entries to `arstar_admin_audit_logs`.

---

## 4. Support Outbound Email Configuration

- Outbound email uses the Resend HTTP API when `RESEND_API_KEY` (and optional `ARSTAR_SUPPORT_FROM_EMAIL`) is set.
- If `RESEND_API_KEY` is absent, `getSupportEmailDeliveryConfig()` returns `configured: false` (`email_not_configured`). Setting unused `SMTP_HOST` variables does **not** falsely mark email as configured.
- Every admin reply logs exact delivery telemetry (`email_sent` + provider ID, `email_failed` + error text, or `email_not_configured`) in `brandmind_support_messages`.
