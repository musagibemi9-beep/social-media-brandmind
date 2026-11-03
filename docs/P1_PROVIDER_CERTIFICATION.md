# BrandMind P1 — Social Publishing Connector Certification

Status: Adapter contract-tested in code; live provider certification PENDING.
Reviewed: 2026-11-03. No publish, delete, token refresh or scheduled-target mutation is performed by offline tests.

## Implemented adapter capabilities (NOT live certification)

| Connector | Adapter path | Preflight | Live certificate |
|---|---|---|---|
| Facebook Pages | Text, single-photo and multi-photo feed | HTTP(S) images, at most 20; unsupported known formats blocked | Pending |
| Instagram Professional | One JPEG, 2–10 JPEG carousel | JPEG-only known extensions, video blocked, carousel child flag | Pending |
| LinkedIn | Text, one image, 2–20 organic MultiImage | Reject WebP/AVIF/HEIC, limit 20, no video | Pending |
| X | Text, up to four images | Reject WebP/AVIF/HEIC, limit four; adapter enforces MIME/5 MB | Pending; historical X failures unresolved |
| Bluesky | Text or up to four blob images | 300 graphemes, image formats, 2 MB per image | Pending |

Code capability and preflight checks do not prove permissions, rate limits, media bytes, provider visibility, or receipt accuracy.

## Completed automated contract checks

- Request payload tests: Facebook photo and multi-photo feed, Instagram JPEG and carousel child flag, LinkedIn single/MultiImage URNs, X post media IDs, Bluesky ATProto post and image embeds.
- Preflight tests: known unsupported formats, limits, media kind and URL validation, Bluesky text limit.
- CI unit tests and typecheck; no outbound provider requests by these new tests.
- Existing idempotency, uncertain outcome monitoring and manual audit recovery preserved.

## Live certification acceptance (requires approved dedicated test accounts)

1. Facebook: text, JPEG single photo, PNG single photo and 2-photo feed; native post receipt, 4xx and expired scope validation.
2. Instagram: accessible public JPEG, 2-photo JPEG carousel; container status, published media ID; Instagram Login and Facebook Login separately; deny PNG and inaccessible file.
3. LinkedIn: member and organization scoped text, 1 image, 2 images; record URNs and x-restli-id receipt; revoked permission safety.
4. X: reauthorize test account; text and one small JPEG; confirm media.write rights, media ID, post ID, safe response timeout handling. Do not retry existing failed X posts.
5. Bluesky: 300-grapheme text, one image, two image blobs <=2MB, inspect native post URI; reject >300 graphemes.
6. Mixed destinations: one success/one failure, transient network error, duplicate request, brand/account mismatch; check audit and no duplicate postings.

Pass criterion: actual approved test-account post, verified native receipt/permalink, correct content target status, no unintended content changes.

## Unfinished limitations

- No real provider test-account publish occurred in this contract pass; no connector is declared fully certified.
- Public media URLs with no recognizable extension still need a trusted bounded MIME/byte probe before upload.
- X text-length weighting needs the provider-compatible rules, not a naive JavaScript char count.
- Instagram parent/child container timing and quota need an integration fixture.
- Provider posting errors remain ambiguous after timeouts until a native receipt can be verified.

## References

- Meta: https://developers.facebook.com/docs/instagram-platform/content-publishing/
- LinkedIn Posts: https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/posts-api
- LinkedIn MultiImage: https://learn.microsoft.com/en-us/linkedin/marketing/community-management/shares/multiimage-post-api
- Bluesky: https://docs.bsky.app/docs/tutorials/creating-a-post
- X: https://docs.x.com/x-api

## P1 media readiness and certification dashboard (2026-11-03)

Dashboard: /dashboard/publishing/certification

- **Provider access** shows connected accounts within the active workspace, their recorded publishing scopes, and any missing permissions. The dashboard never treats successful historical targets or connected OAuth as live certification.
- **Media inspector** checks a saved post on request using /api/publishing/media-readiness. The route requires the user's RLS-scoped content; it cannot inspect arbitrary user-supplied URLs.
- **Byte validation** fetches only the first 64 bytes from BrandMind's exact configured Supabase public media bucket host (strict HTTPS origin and public bucket path, redirect disabled, 6-second timeout). It compares magic bytes, reported MIME, file-size metadata, and adapter-supported formats/limits.
- **Before dispatch** Publish Now, scheduling and the shared publishing adapter reject confirmed missing files (403/404), bad bytes, mismatched MIME, unsupported formats or oversized files. A transient upstream error is labeled unverified, not proof that the file is ready.
- **External links and unsigned CDN files** are explicitly unverified and are not fetched server-side. The existing behavior for these links is preserved rather than silently modifying historical schedules.
- **Security:** No arbitrary network URL probes, DNS suffix host matching, third-party redirects, credential reads or social provider publishing is performed by the dashboard. New tests exercise spoofed hosts, redirects, actual bytes vs extension, wrong MIME, file-size limits and unknown sizes.
- **Scope of verification:** Byte and format checks do not verify image pixel dimensions or aspect ratios, social provider permission grants, API rate limits, an actual provider acceptance receipt or cross-platform live publishing. These remain certification acceptance tasks.

No social posts, token refreshes or account modifications should be triggered by a media-readiness inspection.
