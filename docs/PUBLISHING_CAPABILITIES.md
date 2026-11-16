# Publishing capability registry — current adapter contract

Status: **P1 implementation increment** (2026-11-03); capability preflight is not an authenticated provider certification.

The API-side `src/lib/social/publishing-preflight.ts` is called by manual schedule, publish-now, MCP schedule/reschedule/retry, the retry API, and the last-line publishing adapter. No auto-publish or account connection changes are part of this milestone.

| Destination | Current BrandMind adapter | Preflight checks | Not yet verified/implemented |
| --- | --- | --- | --- |
| Facebook Pages | Text; 1 image; multiple photos via feed | Permanent URL; rejects known video uploads | Video, link preview, page-level app review, sustained real-provider publish acceptance |
| Instagram professional | One image; image carousel | At least 1 image, at most 10, reject known video URLs | Video/Reels, processing nuances, account/page mapping and repeated media acceptance |
| LinkedIn personal | Text; one/multiple images | At most 20 images; rejects known video | Organization Page publishing, video, analytics permissions |
| X | Text; image upload | At most 4 media; JPEG/PNG/GIF only by known filename | Video; provider-tier media upload/refresh acceptance |
| Bluesky | Text; up to 4 images | Max 300 graphemes and 3,000 UTF-8 bytes; at most 4 images | Video, media variant features |
| TikTok | Exactly one video, provider Direct Post adapter | Requires one video; rejects known images | Platform/provider approvals; multi-media video variants |
| Pinterest | OAuth, board selector and one-image Pin publisher (pilot) | Exactly one stored JPEG/PNG, chosen board, provider credentials | Real Pinterest account approval and controlled acceptance tests; disabled by default |
| Threads, YouTube, Reddit, Snapchat | Existing adapters differ; review current platform registry | Provider-specific checks | Real-provider certification still required |

## Validation contracts

- All selected publishing destinations must be eligible; a multi-target schedule fails atomically if one selected destination has a known blocker.
- Uploaded media URLs must use stable HTTP(S) schemes. MIME/size/codec verification is still needed at the provider/media-processing layer.
- Known video file types are rejected on image-only adapters. Unknown URL extensions are **not** considered proof that media is compatible.
- Provider authorization, media accessibility, image dimensions, rate limits, content policies and format permissions are **not** certified by local preflight. Only actual provider acceptance tests can establish those.
- Invalid content must **not** mark a social account disconnected. It may fail a publishing target.
- Never retry an uncertain provider outcome automatically without checking whether the post already exists.

## Remaining P1 gates

1. Add actual provider-backed staging/test-account acceptance matrix for each advertised adapter, without publishing on customer accounts.
2. Persist and use media MIME/bytes/dimensions from uploads, rather than filename inference alone.
3. Add per-target provider idempotency, media timeout classification, transient retry policy and rate-limit handling.
4. Implement platform-specific captions/media variations and full status in the UI.
5. Preserve tenant isolation and audit producer/provider operations.
