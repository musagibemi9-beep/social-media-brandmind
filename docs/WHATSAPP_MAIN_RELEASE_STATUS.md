# WhatsApp Business on production main — integration gate

Last consolidated source commit: 2026-11-21.
Production URL: https://social-media-brandmind.vercel.app/
Only commit on `main`. Never treat the additional Vercel alias URL as another production app.

## Reality check
- Meta accepted the GET verification handshake and the webhook verification token is configured. This **does not** establish receipt of actual signed POST events.
- `META_WHATSAPP_APP_SECRET` was absent from production when inspected.
- The live Supabase database did not yet contain any `brandmind_whatsapp_*` tables when inspected.
- WhatsApp API access token and webhook verification token are different. The webhook verify token cannot sign incoming notifications or authorize sending.
- Full multi-tenant module source and draft migrations have been consolidated from the previous development branch. **No migrations applied and no messaging flags enabled.**
- GitHub Actions jobs on the previous branch failed without useful logs/steps; test pass is **not established**.
- All WhatsApp receiver, processor, signup and outbound functions must remain off until their real dependencies and database/Meta acceptance tests pass.

## Remaining release steps
1. Obtain a working GitHub/Vercel build/test signal; fix compile, type and unit failures.
2. Validate all WhatsApp migrations on an isolated test database; test two workspaces, duplicate callbacks, unknown phone mappings, and replay handling. Review privacy retention and opt-out.
3. For Meta's *specific WhatsApp app*, set `META_WHATSAPP_APP_SECRET` in Vercel secure production variables (owner action). Do not confuse it with `WHATSAPP_WEBHOOK_VERIFY_TOKEN` or a temporary API access token.
4. Authorize each business separately. Save verified WABA/phone mapping and encrypt access tokens server-side. Do not link another customer's number to an unrelated brand.
5. Receive and safely process Meta signed notifications with inbox worker in a controlled test.
6. Enable live business messaging and send/receive only after permissions, consent and test receipts are verified.

## No changes to existing WhatsApp number
Do not migrate, register or detach the user's production phone number while testing. Use the Meta test number and controlled business account. Never send API secrets or tokens into chat or GitHub.

## Verified follow-up — 2026-11-21
- Production Next.js build for `c9b8ce8` passed and Vercel marked it READY on `social-media-brandmind.vercel.app`.
- All four additive WhatsApp migrations have now been applied to BrandMind Supabase: connection map, conversation/message tables with CRM links, signup sessions/encrypted token storage, and private inbox processor.
- Catalog inspection confirms row-level security enabled on all seven WhatsApp tables; anonymous/authenticated clients cannot INSERT directly. The processing RPC can only be executed by service_role, not anonymous/authenticated roles.
- No WhatsApp business connection row or inbound message has been verified. The receiver/processor/signup switches remain disabled; production is **not yet sending or receiving messages**.
- Next external requirement is the Meta **App Secret** of the correct WhatsApp app, configured privately in Vercel (not the webhook verify token, not the API access token). Then verify WABA/phone account mapping and an actual signed test message before enabling the processor.
