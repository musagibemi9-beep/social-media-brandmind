# CRM implementation sequence
Source: original master strategy sections 03, 07, 08; reconfirmed 2026-11-25.
1. Customer area and lead pipeline, overview, lead contacts and won leads, existing read-only WhatsApp inbox: initial source implementation.
2. Persistent follow-up tasks, contact lifecycle/history, assignment, consent/opt-out, export/delete, per-brand role checks and isolation tests.
3. Unified customer inbox: verify WhatsApp receive/read, then authorized replies; Messenger, Instagram, email and Telegram only where supported. Normalize conversations, deduplicate, assign; no send without authorization/consent and approval. 
4. Authorized Gmail/Outlook draft/send workflows; narrow access, verified sender, consent, approvals and delivery handling.
5. Website leads: signed opt-in forms/webhooks, deduplication and attribution; commerce connectors after provider verification. No invented sales.
6. Conversion analytics: actual lead/order data, attribution limitations and source reports. AI assistance gated by membership, permissions, entitlements, approval and opt-out. 
7. Custom entitlement rollout after verified tests and approved commercial mapping. Do not enable paid services or claim working connectors before testing.
UI: compact task-first tabs, readable real icons, support on demand, no unnecessary explanations. Add only operational modules to nav. Existing read-only WhatsApp connection is not a unified multi-channel inbox. 

## Increment 2026-11-25
Overview release 30b309e READY. Production additive migration 20261125063507 arstarcom_crm_followups succeeded and RLS confirmed enabled. Follow-ups: self-assigned private tasks with due dates, Today/Overdue/Upcoming/Completed, complete/reopen; composite brand/lead foreign key and restricted column grants; no outbound work. Added source-based lead reporting (not verified sales) and read-only existing WhatsApp conversation messages, same brand scope. UI and authenticated security tests pending. Assignment to others, contact consent/history/export/delete, real order/lead integrations, email and AI execution remain incomplete. No paid branch or providers activated. No fake modules. 

## Contact activity and email draft increment
03a661e READY. Production migration 20261125065409 applied; RLS confirmed on both new tables. Contact profile links, contact edits, append-only notes and opt-outs, related follow-ups, author-private manual email drafts, email drafts tab. Unknown consent never treated as permission; app refuses new/edited drafts after recorded opt-out or unavailable preference lookup. Database draft insertion itself is not a sending gate; no send function exists. Full contact-level consent/identity resolution, role/assignment, export/delete, provider OAuth, opt-in website ingestion, commerce and AI remain pending. No real customer data inserted; database had zero leads and verified WhatsApp connections. No new provider authorization. Build and authenticated security tests pending.
