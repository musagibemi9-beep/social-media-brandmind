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
