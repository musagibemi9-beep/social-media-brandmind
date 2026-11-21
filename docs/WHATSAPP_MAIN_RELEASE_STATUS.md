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
