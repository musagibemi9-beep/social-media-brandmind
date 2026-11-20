
## WhatsApp Business — planned CRM messaging integration

WhatsApp Business requires its own provider onboarding rather than feed-style social publishing. It is listed under **All networks** as **Request**, not Connect, until a production-grade integration exists.

**Required implementation gates:**
- [ ] Set up Meta WhatsApp Business Platform (WABA), permitted business account, and registered phone number.
- [ ] Configure Embedded Signup for customer-owned business connections, with correct Meta access and App Review.
- [ ] Persist phone number ID and WABA ID with per-brand authorization; store tokens encrypted and support revocation.
- [ ] Verify inbound webhook signatures and handle status updates idempotently.
- [ ] Create brand-isolated customer inbox, opt-in/opt-out handling, and contact-to-lead linking.
- [ ] Implement approved message-template management and consent-compliant outbound messaging.
- [ ] Enforce WhatsApp's customer-service window, template policy, messaging quality and rate limits.
- [ ] Add audit logging, data-retention/privacy controls, deletion handling and restricted access.
- [ ] Test provider-approved send/receive flows, webhook recovery and cross-brand isolation.
- [ ] Only then mark the WhatsApp Business connector live.

**Status:** Developer connection and CRM messaging flow not yet implemented. App review / business registration may be required. No messages will be sent from this request listing.
