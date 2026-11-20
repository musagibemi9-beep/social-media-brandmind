# BrandMind — social publishing and video support

**Audit date:** 2026-11-20  
**Source:** `src/lib/social/publishing-capabilities.ts`, `publishing-preflight.ts`, `social-publishing.ts`, and `docs/P1_PROVIDER_CERTIFICATION.md`.  
**Important:** “Adapter exists” means a code path exists; it is not proof of provider approval or successful live publishing.

## Current adapter matrix

| Network | Text | Images | Videos, Reels or Shorts | State / next work |
| --- | --- | --- | --- | --- |
| Facebook Pages | Code | 1–20 photos | **Not built** | Implement Meta video/Reels upload, Page token checks, processing/receipt and insight metrics. |
| Instagram Professional | No text-only | 1 JPEG or 2–10 JPEG carousel | **Not built** | Implement Reels/video container creation, media processing, publishing and metrics; provider permissions and media specifications must be tested. |
| TikTok | No text-only | Not supported by current adapter | **Video upload adapter exists** | Developer verification **pending**. Certify permissions, supported files, upload chunks, privacy controls, publish status and analytics. Do not enable unrestricted production publishing. |
| YouTube | No text-only | Thumbnails not independently published | **Private video upload pilot exists** | Gated by `YOUTUBE_PUBLISHING_ENABLED`; channel identity validation; 64 MB BrandMind pilot limit; Google review, upload tests, provider receipt, video processing and analytics remain. Shorts classification is controlled by YouTube. |
| LinkedIn | Code | 1–20 images | **Not built** | Implement member/organization video upload with correct permissions, media processing and receipts. |
| Threads | Code | 1 or 2–10-image carousel | **Not built** | Implement Threads video containers, polling and native publication confirmation; request insights permission separately. |
| X | Code | Up to 4 images | **Not built** | Implement video media upload/processing only if API plan permits; test quota, costs and account entitlements. |
| Bluesky | Code | Up to 4 images | **Not built** | Implement native video service and posting flow with provider-supported limits and access. |
| Pinterest | No text-only | Single image Pin pilot | **Not built** | App access pending. Verify boards, approved Pin publishing, and future video Pin entitlement. |
| Google Business Profile | Not in publishing adapter | Not in publishing adapter | **Not built** | Approval-dependent; verify current Google Business Profile APIs and supported post media and reporting before implementation. |
| WhatsApp Business | Not in publishing adapter | Not in publishing adapter | Not a public feed-publishing adapter | Plan a separate consent-based messaging/inbox workflow, provider template approval and webhook handling. |

## Implementation sequence

1. **Stabilize existing connections and brand isolation.** Reconcile duplicate Facebook Page records and diagnose Page token permission mismatch. Never move or revoke a live account without verifying attached schedules.
2. **Certify YouTube's private-video pilot first.** Verify test account, media validation, resumable upload, Google processing, visibility/receipt, idempotency and read-only metrics. Do not toggle the feature flag on without accepted tests.
3. **Complete TikTok approval.** Keep developer verification marked pending until TikTok confirms. Test video upload once approved.
4. **Add Instagram Reels and Facebook videos.** Separate media-type validations and processing flows, retain image publishing, capture provider post IDs and avoid duplicate retries.
5. **Add Threads and LinkedIn video adapters.** Test independently from image and text connectors.
6. **Evaluate X, Bluesky and Pinterest video features** against actual entitlement, price and provider API constraints.
7. **Add integrated reports** for posts created inside BrandMind and historical externally published posts, labeled separately and scoped by brand.
8. **Then** build social inbox, CRM, lead tracking, later advertising integration, and finally full workspace design refinement.

## Required release gate for EACH video connector

- [ ] Provider OAuth permission and developer approval confirmed.
- [ ] Brand/account identity and publishing rights confirmed.
- [ ] Uploaded media MIME, bytes, length, dimensions, size and URL safety validated for this network.
- [ ] User sees accurate platform preview and explicitly approves the destination account and publication.
- [ ] Upload, processing and status polling work and handle timeouts.
- [ ] Native provider post ID or URL is confirmed before marking published.
- [ ] Idempotency and reconciliation prevent duplicate publishing after uncertain results.
- [ ] Error conditions (invalid media, revoked token, quota, timeout, rejected upload) tested.
- [ ] Actual provider statistics retrieved where permitted; missing metrics display unavailable.
- [ ] Cross-brand authorization tests and production build pass.
- [ ] Evidence (test account, date, commit, provider receipt, reviewer) recorded in the master DOCX.

## Scope of this audit

This is a code-level capability assessment. **No posts or videos were published**, no feature flags enabled, and no OAuth grants changed in this audit.
