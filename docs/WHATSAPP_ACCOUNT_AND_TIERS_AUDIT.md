# WhatsApp and plan status — 2026-11-21

## WhatsApp channel navigation
- `src/app/dashboard/social-accounts/social-accounts-control.tsx` previously hard-coded WhatsApp as `live: false`, sending users to a request form.
- The catalog now shows **Connect**, links to `/dashboard/crm/whatsapp?brand=<selected brand ID>`, where Meta Embedded Signup is owner-initiated.
- This is only account authorization; it does **not** imply message reception/sending is certified. The receiver remains disabled until signed Meta POST verification, business mapping and end-to-end message tests are proven.
- No production number was changed.

## Plans, subscriptions, chat limits
- The current plan catalog advertises Free, Creator and Studio with proposed UGX amounts, but billing is explicitly disabled.
- Account slots are represented in the existing billing plan helper; this does not establish a certified paid-tier checkout or enforce an AI-chat usage quota.
- Paid-tier purchase and AI/chat limits require end-to-end backend enforcement, subscription state changes and billing integration (no placeholder purchase successes).
- Audit authoritative quota enforcement paths and decide actual quotas/prices before enabling paid purchases. Do not invent chat limits.
