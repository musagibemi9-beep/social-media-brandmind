# Creative Intelligence — phase 1 (review-only foundation)

The Design Studio retains its existing local model and manual editable layout tools. The new provider-neutral module adds bounded design-brief normalization, palette/contrast/copy checks, a maximum of one corrective iteration and a mandatory human-review result. It has no network connection, database writes, credential access, or publishing actions. Unit tests use mock providers.

This is not yet a live Cloudflare integration, interface change, image model, or complete graphic designer. Do not enable a hosted provider until an eligible authorized administrator has confirmed account eligibility and the Workers Free plan, reviewed the provider terms and consent/data handling, and verified a server-side account-wide usage limit. Vercel credentials must remain server-side. No real API request should be sent during mock testing.

Next implementation gates: run the unit tests and build, review the authenticated and tenant-scoped endpoint, add an atomic global usage reservation and per-user limits, verify the free-plan hard stop, test provider responses with the authorized administrator, and wire reviewed output into existing editable layers. Keep all publishing and storage actions separate and explicit. Do not activate billing or silently fall back to a paid model.
