# Persistent recurring campaign drafts

This feature depends on the recurrence preview introduced in PR #102. It adds:

- A tenant-scoped campaign record with `paused`, `active`, and terminal `canceled` statuses.
- Immutable, unique draft occurrences for each campaign/local calendar date.
- An atomic `security invoker` database function creating a paused campaign and its draft dates in one transaction.
- Calendar save action and campaign management at `/dashboard/recurring-campaigns`.
- An authenticated API for listing, creating, pausing, resuming and canceling draft campaigns.

## Release safety

**No automatic social publishing is implemented or enabled.** Neither the API nor the new draft tables create `content_targets`, call provider APIs or modify pre-existing posts. `active` is the state of a saved draft plan only. Each draft post must be separately created and explicitly scheduled with existing publishing controls.

## Acceptance checks before merge/deploy

1. Apply migration to an isolated test database first. Verify RLS with two user identities from different workspaces; cross-tenant inserts, reads and updates must fail.
2. Test the atomic function with an invalid or duplicated date and confirm it leaves zero campaign rows.
3. Test 366-day daily recurrence, selected weekdays, monthly day 31, DST gap and DST duplicate cases.
4. Test pause, resume and terminal cancel transitions.
5. Ensure none of the new routes writes to `content_items`, `content_targets` or social account credentials.
6. Run configured GitHub CI, TypeScript and a real browser test before migration or release.

## Deployment dependency

This migration has **not** been applied to production. It is intentionally a reviewed code proposal, not a live database change.
